import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Reportes } from "../api/tipos";
import { OBJETO_ESPADA } from "../pruebas/datos";
import { instalarApi, montarPagina } from "../pruebas/utiles";
import { ResumenSemanal } from "./ResumenSemanal";

const ARMADURA = { ...OBJETO_ESPADA, base_id: "T6_ARMOR_PLATE_SET1", nombre: "Armadura de soldado del maestro", etiqueta: "T6.0" };
const SEMANA: Reportes = {
  ganancia_por_objeto: [
    { objeto: ARMADURA, unidades: 1, bruto: 100_000, impuesto: 4_000, tarifa_publicacion: 2_500, neto: 93_500 },
    { objeto: OBJETO_ESPADA, unidades: 3, bruto: 300_000, impuesto: 12_000, tarifa_publicacion: 0, neto: 288_000 },
  ],
  impuestos: { impuesto_venta: 16_000, tarifa_publicacion: 2_500, total: 18_500 },
  gastos_por_categoria: [
    { categoria: "reparaciones", monto: 300_000 },
    { categoria: "otros", monto: 200_000 },
  ],
  ventas_netas: 381_500,
  gastos_totales: 500_000,
  ingresos_extra: 0,
  ingresos_por_categoria: [],
  pagos_semanales: 0,
  resultado: -118_500,
};
const HOY = new Date("2026-11-25T12:00:00Z"); // miércoles: la semana va del 23 al 29

beforeEach(() => {
  vi.useFakeTimers({ now: HOY, toFake: ["Date"] });
});
afterEach(() => vi.useRealTimers());

const pedidos = (llamadas: ReturnType<typeof instalarApi>) => llamadas.filter((l) => l.ruta === "/api/reportes");

describe("ResumenSemanal", () => {
  it("pide la semana actual completa, de lunes a domingo en hora del servidor", async () => {
    const llamadas = instalarApi({ "GET /api/reportes": SEMANA });
    montarPagina(<ResumenSemanal />);
    expect(screen.getByText("23 nov – 29 nov")).toBeInTheDocument();
    await screen.findByRole("table", { name: /vendido en la semana/i });
    expect(pedidos(llamadas).at(-1)?.params).toEqual({
      desde: "2026-11-23T00:00:00.000Z", hasta: "2026-11-29T23:59:59.999Z",
    });
  });

  it("resume lo que entró por ventas, los gastos y el balance de la semana", async () => {
    instalarApi({ "GET /api/reportes": SEMANA });
    montarPagina(<ResumenSemanal />);
    await screen.findByRole("table", { name: /vendido en la semana/i });
    const cifras = within(screen.getByRole("list", { name: /cifras de la semana/i }));
    expect(cifras.getByTitle("381,500")).toBeInTheDocument(); // ventas netas
    expect(cifras.getByText("4")).toBeInTheDocument(); // objetos vendidos
    expect(cifras.getByTitle("500,000")).toBeInTheDocument(); // gastos
    expect(cifras.getByTitle("-118,500")).toHaveClass("negativo"); // balance
    // los gastos se desglosan por categoría
    expect(screen.getByText("Reparaciones")).toBeInTheDocument();
  });

  it("lista lo vendido por objeto, de lo que más dejó a lo que menos", async () => {
    instalarApi({ "GET /api/reportes": SEMANA });
    montarPagina(<ResumenSemanal />);
    const tabla = await screen.findByRole("table", { name: /vendido en la semana/i });
    const [, primera, segunda, totales] = within(tabla).getAllByRole("row");
    expect(within(primera!).getByText("Espada ancha del maestro")).toBeInTheDocument();
    expect(within(primera!).getByText("3")).toBeInTheDocument();
    expect(within(segunda!).getByText("Armadura de soldado del maestro")).toBeInTheDocument();
    expect(within(segunda!).getByText("6,500")).toBeInTheDocument(); // impuesto + tarifa
    expect(within(totales!).getByTitle("381,500")).toBeInTheDocument();
  });

  it("se mueve a la semana anterior", async () => {
    const llamadas = instalarApi({ "GET /api/reportes": SEMANA });
    montarPagina(<ResumenSemanal />);
    await screen.findByRole("table", { name: /vendido en la semana/i });
    await userEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText("16 nov – 22 nov")).toBeInTheDocument();
    await waitFor(() =>
      expect(pedidos(llamadas).at(-1)?.params).toEqual({ desde: "2026-11-16T00:00:00.000Z", hasta: "2026-11-22T23:59:59.999Z" }),
    );
  });

  it("una semana sin ventas ni gastos lo dice", async () => {
    instalarApi({
      "GET /api/reportes": { ...SEMANA, ganancia_por_objeto: [], gastos_por_categoria: [], ventas_netas: 0, gastos_totales: 0, resultado: 0 },
    });
    montarPagina(<ResumenSemanal />);
    expect(await screen.findByText(/no hubo ventas ni gastos/i)).toBeInTheDocument();
  });
});
