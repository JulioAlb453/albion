import { useMemo } from "react";
import type { Venta } from "../api/tipos";
import { ImagenObjeto } from "../ui/ImagenObjeto";
import { Paginacion, usePaginacion } from "../ui/Paginacion";
import { detalleObjeto, plataCompleta } from "../util/formato";

/** Suma las ventas de un mismo objeto (mismo encantamiento y calidad), sin importar ciudad ni tipo. */
function sumarPorObjeto(ventas: Venta[]) {
  const grupos = new Map<string, { objeto: Venta["objeto"]; unidades: number; neto: number }>();
  for (const { objeto, cantidad, neto } of ventas) {
    const clave = `${objeto.base_id}-${objeto.encantamiento}-${objeto.calidad}`;
    const grupo = grupos.get(clave) ?? { objeto, unidades: 0, neto: 0 };
    grupos.set(clave, { objeto, unidades: grupo.unidades + cantidad, neto: grupo.neto + neto });
  }
  return [...grupos.values()].sort((a, b) => b.neto - a.neto);
}

/** Cuánto se vendió de cada objeto entre las ventas filtradas, para no sumarlas a mano. */
export function TotalesPorObjeto({ titulo, ventas, filtro }: { titulo: string; ventas: Venta[]; filtro: unknown }) {
  const grupos = useMemo(() => sumarPorObjeto(ventas), [ventas]);
  const { visibles, paginacion } = usePaginacion(grupos, filtro);
  const unidades = grupos.reduce((suma, g) => suma + g.unidades, 0);
  const neto = grupos.reduce((suma, g) => suma + g.neto, 0);
  const bruto = ventas.reduce((suma, v) => suma + v.bruto, 0);
  const cargos = ventas.reduce((suma, v) => suma + v.impuesto + v.tarifa_publicacion, 0);
  // Cifras completas, no abreviadas: son las que hay que ingresar.
  const cifras = [[titulo, neto], ["Vendido (bruto)", bruto], ["Impuestos y tarifas", cargos], ["Objetos vendidos", unidades]] as const;

  return (
    <div className="totales-objeto">
      <ul className="estadisticas estadisticas--4" aria-label={titulo}>
        {cifras.map(([etiqueta, valor]) => (
          <li key={etiqueta} className="estadistica">
            <span className="estadistica__etiqueta">{etiqueta}</span>
            <span className="cifra cifra--media">{plataCompleta(valor)}</span>
          </li>
        ))}
      </ul>
      <div className="tabla-envoltorio">
        <table className="tabla" aria-label="Totales por objeto">
          <thead>
            <tr><th>Objeto</th><th className="num">Unidades</th><th className="num">Neto</th></tr>
          </thead>
          <tbody>
            {visibles.map(({ objeto, ...g }) => (
              <tr key={`${objeto.base_id}-${objeto.encantamiento}-${objeto.calidad}`}>
                <td>
                  <div className="tabla__objeto tabla__objeto--imagen">
                    <ImagenObjeto baseId={objeto.base_id} encantamiento={objeto.encantamiento} calidad={objeto.calidad} tamano={36} />
                    <span className="tabla__objeto-texto">
                      <span>{objeto.nombre ?? objeto.base_id}</span>
                      <span className="lista__detalle">{detalleObjeto(objeto)}</span>
                    </span>
                  </div>
                </td>
                <td className="num">{g.unidades}</td>
                <td className="num">{plataCompleta(g.neto)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>{grupos.length} {grupos.length === 1 ? "objeto distinto" : "objetos distintos"}</td>
              <td className="num">{unidades}</td>
              <td className="num">{plataCompleta(neto)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Paginacion {...paginacion} />
    </div>
  );
}
