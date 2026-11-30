import { useMemo, useState } from "react";
import { useReportes } from "../api/consultas";
import { CATEGORIAS_GASTO } from "../api/tipos";
import { Bloque, Plata, Vacio } from "../ui/Bloque";
import { ImagenObjeto } from "../ui/ImagenObjeto";
import { Paginacion, usePaginacion } from "../ui/Paginacion";
import { etiquetaCalidad, plataCompleta, plataCorta } from "../util/formato";
import { domingoDe, hoyServidor, lunesDe } from "../util/semana";
import { CargaFallida } from "./CargaFallida";
import { SelectorSemana } from "./SelectorSemana";

/**
 * Lo vendido en una semana (lunes a domingo, hora del servidor), lo que dejó y lo que se gastó.
 * Los gastos son los registrados; los pagos semanales y otros ingresos van aparte.
 */
export function ResumenSemanal() {
  const [semana, setSemana] = useState(() => lunesDe(hoyServidor()));
  const periodo = useMemo(
    () => ({ desde: `${semana}T00:00:00.000Z`, hasta: `${domingoDe(semana)}T23:59:59.999Z` }),
    [semana],
  );
  const reporte = useReportes(periodo);
  const vendidos = useMemo(
    () => [...(reporte.data?.ganancia_por_objeto ?? [])].sort((a, b) => b.neto - a.neto),
    [reporte.data],
  );
  const { visibles, paginacion } = usePaginacion(vendidos, semana);

  const datos = reporte.data;
  const unidades = vendidos.reduce((suma, g) => suma + g.unidades, 0);
  const cargos = vendidos.reduce((suma, g) => suma + g.impuesto + g.tarifa_publicacion, 0);
  const bruto = vendidos.reduce((suma, g) => suma + g.bruto, 0);

  return (
    <Bloque titulo="Resumen de la semana" columnas={12}>
      <SelectorSemana semana={semana} alCambiar={setSemana} />

      {reporte.isError ? (
        <CargaFallida que="el resumen de la semana" error={reporte.error} alReintentar={() => void reporte.refetch()} />
      ) : !datos ? (
        <p className="texto-2" role="status">Cargando…</p>
      ) : vendidos.length === 0 && datos.gastos_totales === 0 ? (
        <Vacio titulo="Esta semana no hubo ventas ni gastos" />
      ) : (
        <>
          <ul className="estadisticas estadisticas--4" aria-label="Cifras de la semana">
            <li className="estadistica">
              <span className="estadistica__etiqueta">Ingresado por ventas</span>
              <Plata valor={datos.ventas_netas} tamano="media" />
            </li>
            <li className="estadistica">
              <span className="estadistica__etiqueta">Objetos vendidos</span>
              <span className="cifra cifra--media">{unidades}</span>
            </li>
            <li className="estadistica">
              <span className="estadistica__etiqueta">Gastos</span>
              <Plata valor={datos.gastos_totales} tamano="media" />
            </li>
            <li className="estadistica">
              <span className="estadistica__etiqueta">Balance (ventas − gastos)</span>
              <Plata valor={datos.ventas_netas - datos.gastos_totales} tamano="media" conTono />
            </li>
          </ul>

          {datos.gastos_por_categoria.length > 0 && (
            <p className="texto-2">
              Gastos:{" "}
              {datos.gastos_por_categoria.map((g, i) => (
                <span key={g.categoria}>
                  {i > 0 && " · "}
                  {CATEGORIAS_GASTO[g.categoria]} <span title={plataCompleta(g.monto)}>{plataCorta(g.monto)}</span>
                </span>
              ))}
            </p>
          )}

          {vendidos.length === 0 ? (
            <Vacio titulo="Esta semana no se vendió nada" />
          ) : (
            <>
              <div className="tabla-envoltorio">
                <table className="tabla" aria-label="Vendido en la semana">
                  <thead>
                    <tr>
                      <th>Objeto</th><th className="num">Unidades</th><th className="num">Bruto</th>
                      <th className="num">Cargos</th><th className="num">Neto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((g) => (
                      <tr key={`${g.objeto.base_id}-${g.objeto.encantamiento}-${g.objeto.calidad}`}>
                        <td>
                          <div className="tabla__objeto tabla__objeto--imagen">
                            <ImagenObjeto baseId={g.objeto.base_id} encantamiento={g.objeto.encantamiento} calidad={g.objeto.calidad} tamano={36} />
                            <span className="tabla__objeto-texto">
                              <span>{g.objeto.nombre ?? g.objeto.base_id}</span>
                              <span className="lista__detalle">{g.objeto.etiqueta} · {etiquetaCalidad(g.objeto.calidad)}</span>
                            </span>
                          </div>
                        </td>
                        <td className="num">{g.unidades}</td>
                        <td className="num">{plataCompleta(g.bruto)}</td>
                        <td className="num">{plataCompleta(g.impuesto + g.tarifa_publicacion)}</td>
                        <td className="num"><Plata valor={g.neto} tamano="chica" /></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>{vendidos.length} {vendidos.length === 1 ? "objeto distinto" : "objetos distintos"}</td>
                      <td className="num">{unidades}</td>
                      <td className="num">{plataCompleta(bruto)}</td>
                      <td className="num">{plataCompleta(cargos)}</td>
                      <td className="num"><Plata valor={datos.ventas_netas} tamano="chica" /></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <Paginacion {...paginacion} />
            </>
          )}
        </>
      )}
    </Bloque>
  );
}
