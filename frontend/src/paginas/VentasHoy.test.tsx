import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ESPADA, OBJETO_ESPADA, venta } from "../pruebas/datos";
import { instalarApi, montarPagina } from "../pruebas/utiles";
import { diaLocalHaceDias, finDelDia, inicioDelDia } from "../util/formato";
import { Ventas } from "./Ventas";

const ARMADURA = { ...OBJETO_ESPADA, base_id: "T6_ARMOR_PLATE_SET1", nombre: "Armadura de soldado del maestro", etiqueta: "T6.0", encantamiento: 0 };
// la misma espada vendida dos veces, en ciudades distintas, y una armadura
const VENTAS = [
  venta({ id: 1, cantidad: 2, neto: 192_000 }),
  venta({ id: 2, cantidad: 3, neto: 288_000, ciudad: "Caerleon" }),
  venta({ id: 3, objeto: ARMADURA, cantidad: 1, neto: 93_500 }),
];
const RUTAS = {
  "GET /api/ventas": VENTAS,
  "GET /api/ingresos": [],
  "GET /api/reportes": { ganancia_por_objeto: [], impuestos: { impuesto_venta: 0, tarifa_publicacion: 0, total: 0 }, gastos_por_categoria: [], ventas_netas: 0, gastos_totales: 0, ingresos_extra: 0, ingresos_por_categoria: [], pagos_semanales: 0, resultado: 0 },
};

describe("ventas de hoy", () => {
  it("«Hoy» filtra por el día actual y se quita al pulsarlo otra vez", async () => {
    const llamadas = instalarApi(RUTAS);
    montarPagina(<Ventas />);
    const ultima = () => llamadas.filter((l) => l.ruta === "/api/ventas").at(-1)!.params;
    const hoy = diaLocalHaceDias(0);
    const boton = screen.getByRole("button", { name: "Hoy" });
    await userEvent.click(boton);
    await waitFor(() => expect(ultima()).toEqual({ desde: inicioDelDia(hoy), hasta: finDelDia(hoy) }));
    expect(boton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Desde")).toHaveValue(hoy);
    await userEvent.click(boton);
    expect(screen.getByLabelText("Desde")).toHaveValue("");
    expect(boton).toHaveAttribute("aria-pressed", "false");
  });

  it("con fechas elegidas suma las unidades y el neto de cada objeto", async () => {
    instalarApi(RUTAS);
    montarPagina(<Ventas />);
    await screen.findByRole("table", { name: "Ventas registradas" });
    expect(screen.queryByRole("table", { name: "Totales por objeto" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Hoy" }));
    const tabla = await screen.findByRole("table", { name: "Totales por objeto" });
    const [, espada, armadura, total] = within(tabla).getAllByRole("row");
    expect(within(espada!).getByText(ESPADA.nombre)).toBeInTheDocument();
    expect(within(espada!).getByRole("cell", { name: "5" })).toBeInTheDocument();
    expect(within(espada!).getByRole("cell", { name: "480,000" })).toBeInTheDocument();
    expect(within(armadura!).getByRole("cell", { name: "1" })).toBeInTheDocument();
    expect(within(total!).getByText("2 objetos distintos")).toBeInTheDocument();
    expect(within(total!).getByRole("cell", { name: "6" })).toBeInTheDocument();
    expect(within(total!).getByRole("cell", { name: "573,500" })).toBeInTheDocument();
  });

  it("dice cuánto se recaudó hoy, con la cifra exacta", async () => {
    instalarApi(RUTAS);
    montarPagina(<Ventas />);
    await userEvent.click(screen.getByRole("button", { name: "Hoy" }));
    const cifras = await screen.findByRole("list", { name: "Recaudado hoy" });
    const [neto, bruto, cargos, unidades] = within(cifras).getAllByRole("listitem");
    expect(neto).toHaveTextContent("Recaudado hoy573,500");
    expect(bruto).toHaveTextContent("Vendido (bruto)600,000");
    expect(cargos).toHaveTextContent("Impuestos y tarifas24,000");
    expect(unidades).toHaveTextContent("Objetos vendidos6");
  });

  it("para otro día o un periodo la cifra dice de cuándo es", async () => {
    instalarApi(RUTAS);
    montarPagina(<Ventas />);
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-11-20" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-11-20" } });
    expect(await screen.findByRole("list", { name: "Recaudado el 20 nov" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-11-25" } });
    expect(await screen.findByRole("list", { name: "Recaudado en el periodo" })).toBeInTheDocument();
  });
});
