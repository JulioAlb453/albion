import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { instalarApi, montarPagina } from "../pruebas/utiles";
import { reconocerTexto } from "../util/ocr";
import { ImportarBanco } from "./ImportarBanco";

vi.mock("../util/ocr", () => ({ reconocerTexto: vi.fn() }));

// Lo que devuelve el lector con dos capturas que se solapan en la fila de las 19:25.
const CAPTURA_1 = `11/29/2026 19:41 CHAINCITO Retiro 4 -408,837
11/29/2026 19:25  YO23 Depósito dl 995,943`;
const CAPTURA_2 = `11/29/2026 19:25  YO23 Depósito dl 995,943
11/29/2026 19:09 YO23 Depósito £ 13,296 k
—T E 7 Noedagel recam rs`;

const imagen = (nombre: string) => new File(["png"], nombre, { type: "image/png" });

async function leerDosCapturas(rutas: Parameters<typeof instalarApi>[0]) {
  vi.mocked(reconocerTexto).mockResolvedValue([CAPTURA_1, CAPTURA_2]);
  const llamadas = instalarApi(rutas);
  const alTerminar = vi.fn();
  montarPagina(<ImportarBanco alTerminar={alTerminar} />);
  await userEvent.upload(screen.getByLabelText("Capturas"), [imagen("a.png"), imagen("b.png")]);
  await userEvent.click(screen.getByRole("button", { name: "Leer capturas" }));
  const tabla = await screen.findByRole("table", { name: "Movimientos leídos" });
  return { llamadas, alTerminar, tabla };
}

describe("ImportarBanco", () => {
  it("lee las capturas, junta las filas repetidas y marca lo que ya estaba", async () => {
    const { llamadas, tabla } = await leerDosCapturas({ "POST /api/banco/revisar": { repetidos: [true, false, false] } });
    expect(vi.mocked(reconocerTexto).mock.calls[0]![0]).toHaveLength(2);
    const filas = within(tabla).getAllByRole("row").slice(1);
    expect(filas).toHaveLength(3); // la de las 19:25 aparece en las dos capturas y cuenta una vez
    expect(llamadas.find((l) => l.ruta === "/api/banco/revisar")?.cuerpo).toEqual({
      movimientos: [
        { fecha: "2026-11-29T19:41:00.000Z", miembro: "CHAINCITO", monto: -408_837 },
        { fecha: "2026-11-29T19:25:00.000Z", miembro: "YO23", monto: 995_943 },
        { fecha: "2026-11-29T19:09:00.000Z", miembro: "YO23", monto: 13_296_000 },
      ],
    });
    // la que ya estaba queda fuera y no se puede marcar
    expect(within(filas[0]!).getByText("Ya registrado")).toBeInTheDocument();
    expect(within(filas[0]!).getByRole("checkbox")).not.toBeChecked();
    expect(within(filas[0]!).getByRole("checkbox")).toBeDisabled();
    // el monto redondeado pide revisión
    expect(within(filas[2]!).getByText(/redondeado/i)).toBeInTheDocument();
    expect(screen.getByText(/1 línea no se pudo leer/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar 2 movimientos" })).toBeEnabled();
  });

  it("registra lo marcado con las correcciones hechas a mano", async () => {
    const { llamadas, alTerminar, tabla } = await leerDosCapturas({
      "POST /api/banco/revisar": { repetidos: [true, false, false] },
      "POST /api/banco/importar": { registrados: 2, repetidos: 0 },
    });
    const [, deposito, redondeado] = within(tabla).getAllByRole("row").slice(1);
    await userEvent.clear(within(deposito!).getByLabelText("Miembro"));
    await userEvent.type(within(deposito!).getByLabelText("Miembro"), "Y023");
    const monto = within(redondeado!).getByLabelText("Monto");
    await userEvent.clear(monto);
    await userEvent.type(monto, "13296450");
    await userEvent.click(screen.getByRole("button", { name: "Registrar 2 movimientos" }));

    expect(await screen.findByText("Se registraron 2 movimientos.")).toBeInTheDocument();
    expect(llamadas.find((l) => l.ruta === "/api/banco/importar")?.cuerpo).toEqual({
      movimientos: [
        { fecha: "2026-11-29T19:25:00.000Z", miembro: "Y023", monto: 995_943 },
        { fecha: "2026-11-29T19:09:00.000Z", miembro: "YO23", monto: 13_296_450 },
      ],
    });
    await userEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(alTerminar).toHaveBeenCalled();
  });

  it("desmarcar una fila la deja fuera y un monto vacío bloquea el registro", async () => {
    const { tabla } = await leerDosCapturas({ "POST /api/banco/revisar": { repetidos: [false, false, false] } });
    const [retiro, deposito] = within(tabla).getAllByRole("row").slice(1);
    await userEvent.click(within(retiro!).getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Registrar 2 movimientos" })).toBeEnabled();
    await userEvent.clear(within(deposito!).getByLabelText("Monto"));
    expect(screen.getByRole("button", { name: "Registrar 2 movimientos" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(/no válidos/i);
  });

  it("la fecha va como en el juego y se puede corregir", async () => {
    const { llamadas, tabla } = await leerDosCapturas({
      "POST /api/banco/revisar": { repetidos: [false, true, true] },
      "POST /api/banco/importar": { registrados: 1, repetidos: 0 },
    });
    const [retiro] = within(tabla).getAllByRole("row").slice(1);
    const fecha = within(retiro!).getByLabelText("Fecha");
    expect(fecha).toHaveValue("11/29/2026 19:41");
    await userEvent.clear(fecha);
    await userEvent.type(fecha, "11/31/2026 19:41");
    expect(screen.getByRole("button", { name: "Registrar 1 movimiento" })).toBeDisabled();
    await userEvent.clear(fecha);
    await userEvent.type(fecha, "11/28/2026 9:05");
    await userEvent.click(screen.getByRole("button", { name: "Registrar 1 movimiento" }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.ruta === "/api/banco/importar")?.cuerpo).toEqual({
        movimientos: [{ fecha: "2026-11-28T09:05:00.000Z", miembro: "CHAINCITO", monto: -408_837 }],
      }),
    );
  });

  it("si todo ya estaba no hay nada que registrar", async () => {
    await leerDosCapturas({ "POST /api/banco/revisar": { repetidos: [true, true, true] } });
    expect(screen.getByRole("button", { name: "Nada nuevo que registrar" })).toBeDisabled();
  });

  it("cambiar el tipo cambia el signo", async () => {
    const { llamadas, tabla } = await leerDosCapturas({
      "POST /api/banco/revisar": { repetidos: [false, true, true] },
      "POST /api/banco/importar": { registrados: 1, repetidos: 0 },
    });
    const [retiro] = within(tabla).getAllByRole("row").slice(1);
    await userEvent.selectOptions(within(retiro!).getByLabelText("Tipo"), "deposito");
    await userEvent.click(screen.getByRole("button", { name: "Registrar 1 movimiento" }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.ruta === "/api/banco/importar")?.cuerpo).toEqual({
        movimientos: [{ fecha: "2026-11-29T19:41:00.000Z", miembro: "CHAINCITO", monto: 408_837 }],
      }),
    );
  });

  it("si el lector falla lo dice y deja volver a intentar", async () => {
    vi.mocked(reconocerTexto).mockRejectedValue(new Error("sin conexión"));
    instalarApi({});
    montarPagina(<ImportarBanco alTerminar={vi.fn()} />);
    await userEvent.upload(screen.getByLabelText("Capturas"), imagen("a.png"));
    await userEvent.click(screen.getByRole("button", { name: "Leer capturas" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no se pudieron leer las capturas: sin conexión/i);
    expect(screen.getByRole("button", { name: "Leer capturas" })).toBeEnabled();
  });

  it("solo acepta imágenes y se pueden quitar antes de leer", async () => {
    instalarApi({});
    montarPagina(<ImportarBanco alTerminar={vi.fn()} />);
    await userEvent.upload(screen.getByLabelText("Capturas"), [imagen("a.png"), imagen("b.png")]);
    const lista = screen.getByRole("list", { name: "Capturas elegidas" });
    expect(within(lista).getAllByRole("listitem")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Quitar a.png" }));
    expect(within(lista).getAllByRole("listitem")).toHaveLength(1);
  });
});
