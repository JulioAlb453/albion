import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Gasto, Reportes as TipoReportes } from "../api/tipos";
import { OBJETO_ESPADA } from "../pruebas/datos";
import { instalarApi, json, montarPagina, ultimaDescarga } from "../pruebas/utiles";
import { guardarArchivo } from "../util/descargar";
import { diaLocalHaceDias, finDelDia, inicioDelDia } from "../util/formato";
import { Reportes } from "./Reportes";

vi.mock("../util/descargar", () => ({ guardarArchivo: vi.fn() }));

const ARMADURA = { ...OBJETO_ESPADA, base_id: "T6_ARMOR_PLATE_SET1", nombre: "Armadura de soldado del maestro", etiqueta: "T6.0" };
const DATOS: TipoReportes = {
  ganancia_por_objeto: [
    { objeto: OBJETO_ESPADA, unidades: 3, bruto: 300_000, impuesto: 12_000, tarifa_publicacion: 2_500, neto: 285_500 },
    { objeto: ARMADURA, unidades: 1, bruto: 100_000, impuesto: 4_000, tarifa_publicacion: 0, neto: 96_000 },
  ],
  impuestos: { impuesto_venta: 16_000, tarifa_publicacion: 2_500, total: 18_500 },
  gastos_por_categoria: [
    { categoria: "reparaciones", monto: 300_000 },
    { categoria: "compra_equipo", monto: 200_000 },
  ],
  ventas_netas: 381_500,
  gastos_totales: 500_000,
  ingresos_extra: 0,
  ingresos_por_categoria: [],
  pagos_semanales: 0,
  resultado: -118_500,
};
const GASTOS: Gasto[] = [
  { id: 1, categoria: "reparaciones", descripcion: "Set de caerleon", monto: 300_000, fecha: "2026-11-24T10:00:00Z" },
  { id: 2, categoria: "compra_equipo", descripcion: "", monto: 150_000, fecha: "2026-11-26T09:00:00Z" },
  { id: 3, categoria: "compra_equipo", descripcion: "Capas", monto: 50_000, fecha: "2026-11-26T20:00:00Z" },
];
const RUTAS = { "GET /api/reportes": DATOS, "GET /api/gastos": GASTOS };
/** Los bloques aparecen cuando llegan los datos, así que se esperan. */
const bloque = async (titulo: string | RegExp) =>
  within((await screen.findByRole("heading", { name: titulo })).closest("section")!);
const ultima = (llamadas: ReturnType<typeof instalarApi>, ruta = "/api/reportes") => llamadas.filter((l) => l.ruta === ruta).at(-1)!;

describe("resumen", () => {
  it("muestra el resultado del periodo, aunque sea negativo", async () => {
    instalarApi(RUTAS);
    montarPagina(<Reportes />);
    const resultado = await bloque("Resultado del periodo");
    expect(await resultado.findByTitle("-118,500")).toHaveTextContent("-118.5 k");
    expect(resultado.getByText(/381\.5 k de ventas netas/)).toBeInTheDocument();
    expect(resultado.getByText(/500 k de gastos/)).toBeInTheDocument();
    // sin otros ingresos ni pagos semanales no se mencionan
    expect(resultado.queryByText(/otros ingresos|pagos semanales/i)).not.toBeInTheDocument();
  });

  it("el resultado suma otros ingresos y resta pagos semanales", async () => {
    instalarApi({ "GET /api/reportes": { ...DATOS, ingresos_extra: 2_000_000, ingresos_por_categoria: [{ categoria: "donacion", monto: 2_000_000 }], pagos_semanales: 300_000, resultado: 1_581_500 } });
    montarPagina(<Reportes />);
    const resultado = await bloque("Resultado del periodo");
    expect(await resultado.findByText(/\+ 2 M de otros ingresos/)).toBeInTheDocument();
    expect(resultado.getByText(/− 300 k de pagos semanales/)).toBeInTheDocument();
  });

  it("dice cuánto se pagó en impuestos y qué parte de lo vendido se fue en ellos", async () => {
    instalarApi(RUTAS);
    montarPagina(<Reportes />);
    const impuestos = await bloque("Impuestos pagados");
    expect(await impuestos.findByTitle("18,500")).toHaveTextContent("18.5 k");
    expect(impuestos.getByText(/4\.6 % de lo vendido/)).toBeInTheDocument();
    expect(impuestos.getByText("Impuesto de venta")).toBeInTheDocument();
    expect(impuestos.getByText("Tarifa de publicación")).toBeInTheDocument();
  });

  it("reparte los gastos por categoría", async () => {
    instalarApi(RUTAS);
    montarPagina(<Reportes />);
    const gastos = await bloque("Gastos por categoría");
    expect(await gastos.findByText("Reparaciones")).toBeInTheDocument();
    expect(gastos.getByText("Compra de equipo")).toBeInTheDocument();
  });

  it("muestra los objetos vendidos más caros con su precio unitario, unidades y neto", async () => {
    instalarApi(RUTAS);
    montarPagina(<Reportes />);
    const filas = within(await screen.findByRole("table")).getAllByRole("row");
    expect(filas).toHaveLength(1 + 2);
    // espada: 300 000 / 3 = 100 000 cada una; armadura: 100 000 la única
    expect(within(filas[1]!).getByText("Espada ancha del maestro")).toBeInTheDocument();
    expect(within(filas[1]!).getByText("100,000")).toBeInTheDocument();
    expect(within(filas[1]!).getByText("3")).toBeInTheDocument();
    expect(within(filas[1]!).getByTitle("285,500")).toBeInTheDocument();
    expect(within(filas[2]!).getByText("Armadura de soldado del maestro")).toBeInTheDocument();
  });

  it("de todo lo vendido solo muestra las 5 más caras por unidad, de mayor a menor", async () => {
    const vendidos = [1, 7, 3, 9, 2, 8, 5].map((millones, n) => ({
      objeto: { ...OBJETO_ESPADA, base_id: `T6_X${n}`, nombre: `Objeto de ${millones} M` },
      unidades: 2, bruto: millones * 2_000_000, impuesto: 0, tarifa_publicacion: 0, neto: millones * 2_000_000,
    }));
    instalarApi({ ...RUTAS, "GET /api/reportes": { ...DATOS, ganancia_por_objeto: vendidos } });
    montarPagina(<Reportes />);
    const filas = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
    expect(filas.map((f) => within(f).getByText(/^Objeto de/).textContent)).toEqual([
      "Objeto de 9 M", "Objeto de 8 M", "Objeto de 7 M", "Objeto de 5 M", "Objeto de 3 M",
    ]);
    expect(screen.getByText(/5 más caros de 7 objetos vendidos/i)).toBeInTheDocument();
  });

  it("sin ventas en el periodo lo dice", async () => {
    instalarApi({ "GET /api/reportes": { ...DATOS, ganancia_por_objeto: [], impuestos: { impuesto_venta: 0, tarifa_publicacion: 0, total: 0 }, ventas_netas: 0, resultado: -500_000 } });
    montarPagina(<Reportes />);
    expect(await screen.findByText(/sin ventas en este periodo/i)).toBeInTheDocument();
  });

  it("si el reporte falla lo dice y deja reintentar", async () => {
    instalarApi({ "GET /api/reportes": json({ detail: "Falló la base de datos" }, 500) });
    montarPagina(<Reportes />);
    expect(await screen.findByText(/no se pudo cargar el reporte/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reintentar/i })).toBeInTheDocument();
  });
});

describe("gastos del periodo", () => {
  it("resume total, cantidad, promedio por día y el gasto más grande", async () => {
    instalarApi(RUTAS);
    montarPagina(<Reportes />);
    const gastos = await bloque("Gastos del periodo");
    expect(await gastos.findByTitle("500,000")).toBeInTheDocument(); // total
    expect(gastos.getByText("3")).toBeInTheDocument(); // cantidad
    // del 24 al 26: 3 días, 500 000 / 3
    expect(gastos.getByTitle("166,667")).toBeInTheDocument();
    expect(gastos.getByText(/set de caerleon/i)).toBeInTheDocument();
  });

  it("grafica lo gastado cada día, con los días sin gastos en cero", async () => {
    instalarApi(RUTAS);
    montarPagina(<Reportes />);
    const gastos = await bloque("Gastos del periodo");
    const grafica = await gastos.findByRole("img", { name: /gastos por día/i });
    expect(grafica).toHaveAccessibleName(/24 nov.*300 k.*25 nov.*0.*26 nov.*200 k/i);
  });

  it("pide los gastos del mismo periodo", async () => {
    const llamadas = instalarApi(RUTAS);
    montarPagina(<Reportes />);
    await bloque("Gastos del periodo");
    await userEvent.click(screen.getByRole("button", { name: "30 días" }));
    await waitFor(() => expect(ultima(llamadas, "/api/gastos").params).toEqual({ desde: inicioDelDia(diaLocalHaceDias(30)) }));
  });

  it("sin gastos en el periodo lo dice", async () => {
    instalarApi({ ...RUTAS, "GET /api/gastos": [] });
    montarPagina(<Reportes />);
    const gastos = await bloque("Gastos del periodo");
    expect(await gastos.findByText(/sin gastos en este periodo/i)).toBeInTheDocument();
  });
});

describe("periodo", () => {
  it("arranca con todo el historial", async () => {
    const llamadas = instalarApi(RUTAS);
    montarPagina(<Reportes />);
    await screen.findByRole("table");
    expect(ultima(llamadas).params).toEqual({});
    expect(screen.getByRole("button", { name: "Todo" })).toHaveAttribute("aria-pressed", "true");
  });

  it("los atajos piden los últimos días en hora local", async () => {
    const llamadas = instalarApi(RUTAS);
    montarPagina(<Reportes />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "30 días" }));
    await waitFor(() => expect(ultima(llamadas).params).toEqual({ desde: inicioDelDia(diaLocalHaceDias(30)) }));
    expect(screen.getByRole("button", { name: "30 días" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Todo" }));
    await waitFor(() => expect(ultima(llamadas).params).toEqual({}));
  });

  it("también se puede elegir un rango a mano", async () => {
    const llamadas = instalarApi(RUTAS);
    montarPagina(<Reportes />);
    await screen.findByRole("table");
    fireEvent.change(screen.getByLabelText(/desde/i), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText(/hasta/i), { target: { value: "2026-11-15" } });
    await waitFor(() => expect(ultima(llamadas).params).toEqual({ desde: inicioDelDia("2026-11-01"), hasta: finDelDia("2026-11-15") }));
    expect(screen.getByRole("button", { name: "Todo" })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("exportar", () => {
  it("baja el reporte del periodo en Excel (todas las tablas) o en CSV (por objeto)", async () => {
    const archivo = () => new Response("x", { headers: { "content-disposition": 'attachment; filename="reportes-2026-11-25.xlsx"' } });
    const llamadas = instalarApi({ ...RUTAS, "GET /api/reportes/exportar": archivo });
    montarPagina(<Reportes />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "30 días" }));
    await userEvent.click(screen.getByRole("button", { name: /exportar excel/i }));
    await waitFor(() => expect(guardarArchivo).toHaveBeenCalled());
    expect(await ultimaDescarga()).toEqual({ nombre: "reportes-2026-11-25.xlsx", contenido: "x" });
    expect(ultima(llamadas, "/api/reportes/exportar").params).toEqual({ desde: inicioDelDia(diaLocalHaceDias(30)), formato: "xlsx" });

    await userEvent.click(screen.getByRole("button", { name: /exportar csv/i }));
    await waitFor(() => expect(ultima(llamadas, "/api/reportes/exportar").params.formato).toBe("csv"));
  });
});
