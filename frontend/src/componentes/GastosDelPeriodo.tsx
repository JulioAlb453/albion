import { useGastos, type Periodo } from "../api/consultas";
import { CATEGORIAS_GASTO, type Gasto } from "../api/tipos";
import { Bloque, Plata, Vacio } from "../ui/Bloque";
import { fechaHora } from "../util/formato";
import { CargaFallida } from "./CargaFallida";
import { GraficaGastosDiarios } from "./Graficas";

const DIA_MS = 86_400_000;

/** Lo gastado por día (hora del servidor, UTC), del primer al último gasto, con los días vacíos en cero. */
export function gastosPorDia(gastos: Gasto[]): { fecha: string; monto: number }[] {
  if (gastos.length === 0) return [];
  const porDia = new Map<string, number>();
  for (const g of gastos) {
    const dia = new Date(g.fecha).toISOString().slice(0, 10);
    porDia.set(dia, (porDia.get(dia) ?? 0) + g.monto);
  }
  const dias = [...porDia.keys()].sort();
  const puntos = [];
  for (let t = Date.parse(dias[0]!); t <= Date.parse(dias.at(-1)!); t += DIA_MS) {
    const fecha = new Date(t).toISOString().slice(0, 10);
    puntos.push({ fecha, monto: porDia.get(fecha) ?? 0 });
  }
  return puntos;
}

export function GastosDelPeriodo({ periodo }: { periodo: Periodo }) {
  const gastos = useGastos(periodo);

  if (gastos.isError) {
    return (
      <Bloque titulo="Gastos del periodo" columnas={12}>
        <CargaFallida que="los gastos" error={gastos.error} alReintentar={() => void gastos.refetch()} />
      </Bloque>
    );
  }
  if (!gastos.isSuccess) {
    return <Bloque titulo="Gastos del periodo" columnas={12}><p className="texto-2" role="status">Cargando…</p></Bloque>;
  }
  if (gastos.data.length === 0) {
    return <Bloque titulo="Gastos del periodo" columnas={12}><Vacio titulo="Sin gastos en este periodo" /></Bloque>;
  }

  const lista = gastos.data;
  const puntos = gastosPorDia(lista);
  const total = lista.reduce((suma, g) => suma + g.monto, 0);
  const mayor = lista.reduce((a, b) => (b.monto > a.monto ? b : a));

  return (
    <Bloque titulo="Gastos del periodo" columnas={12}>
      <div className="estadisticas estadisticas--4">
        <div className="estadistica">
          <span className="estadistica__etiqueta">Total gastado</span>
          <Plata valor={total} tamano="media" />
        </div>
        <div className="estadistica">
          <span className="estadistica__etiqueta">Gastos registrados</span>
          <span className="cifra cifra--media">{lista.length}</span>
        </div>
        <div className="estadistica">
          <span className="estadistica__etiqueta">Promedio por día</span>
          <Plata valor={Math.round(total / puntos.length)} tamano="media" />
        </div>
        <div className="estadistica">
          <span className="estadistica__etiqueta">Gasto más grande</span>
          <Plata valor={mayor.monto} tamano="media" />
          <span className="lista__detalle">
            {mayor.descripcion || CATEGORIAS_GASTO[mayor.categoria]} · {fechaHora(mayor.fecha)}
          </span>
        </div>
      </div>
      <GraficaGastosDiarios puntos={puntos} />
      <p className="nota">Los días se cuentan en hora del servidor (UTC). No incluye pagos semanales.</p>
    </Bloque>
  );
}
