import { useEffect, useId, useState } from "react";
import { useImportarBanco, useRevisarBanco, type MovimientoBanco } from "../api/consultas";
import { Insignia } from "../ui/Bloque";
import { Icono } from "../ui/Icono";
import { plataCompleta } from "../util/formato";
import { reconocerTexto } from "../util/ocr";
import { leerRegistro, unirCapturas, type MovimientoLeido } from "../util/registroBanco";

interface Fila {
  id: number;
  incluir: boolean;
  repetido: boolean;
  deposito: boolean;
  /** Como la muestra el juego, para compararla con la captura: "11/29/2026 21:31" (UTC). */
  fecha: string;
  miembro: string;
  cantidad: string;
  dudas: string[];
}

type Etapa =
  | { tipo: "elegir" }
  | { tipo: "leyendo"; hechas: number }
  | { tipo: "revisar" }
  | { tipo: "listo"; registrados: number; repetidos: number };

/** "2026-11-29T21:31:00.000Z" → "11/29/2026 21:31", el formato del juego. */
function comoElJuego(iso: string): string {
  const [, anio, mes, dia, hora] = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(iso)!;
  return `${mes}/${dia}/${anio} ${hora}`;
}

function desdeElJuego(texto: string): string | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*$/.exec(texto);
  if (!m) return null;
  const [mes, dia, anio, hora, minuto] = m.slice(1).map(Number) as [number, number, number, number, number];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia, hora, minuto));
  const valida = fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia && hora < 24 && minuto < 60;
  return valida ? fecha.toISOString() : null;
}

const aFila = (m: MovimientoLeido, id: number, repetido: boolean): Fila => ({
  id, repetido, incluir: !repetido, deposito: m.monto > 0, fecha: comoElJuego(m.fecha),
  miembro: m.miembro, cantidad: String(Math.abs(m.monto)), dudas: m.dudas,
});

function aMovimiento(f: Fila): MovimientoBanco | null {
  const cantidad = Number(f.cantidad);
  const fecha = desdeElJuego(f.fecha);
  if (!f.miembro.trim() || !Number.isInteger(cantidad) || cantidad <= 0 || !fecha) return null;
  return { fecha, miembro: f.miembro.trim(), monto: f.deposito ? cantidad : -cantidad };
}

const esImagen = (archivo: File) => archivo.type.startsWith("image/");

/**
 * Lee capturas del registro del tesoro del gremio y, después de revisarlas, registra los
 * depósitos como ingresos y los retiros como gastos. Lo que ya estaba registrado se salta.
 */
export function ImportarBanco({ alTerminar }: { alTerminar: () => void }) {
  const [imagenes, setImagenes] = useState<File[]>([]);
  const [etapa, setEtapa] = useState<Etapa>({ tipo: "elegir" });
  const [filas, setFilas] = useState<Fila[]>([]);
  const [descartadas, setDescartadas] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const revisar = useRevisarBanco();
  const importar = useImportarBanco();
  const idArchivo = useId();

  const agregar = (nuevas: File[]) => {
    const validas = nuevas.filter(esImagen);
    if (validas.length) setImagenes((ya) => [...ya, ...validas]);
  };

  // Pegar una captura (Ctrl+V) mientras se eligen las imágenes.
  useEffect(() => {
    if (etapa.tipo !== "elegir") return;
    const alPegar = (evento: ClipboardEvent) => {
      const archivos = [...(evento.clipboardData?.files ?? [])].filter(esImagen);
      if (!archivos.length) return;
      evento.preventDefault();
      agregar(archivos.map((a, i) => new File([a], a.name && a.name !== "image.png" ? a.name : `captura-pegada-${Date.now()}-${i}.png`, { type: a.type })));
    };
    window.addEventListener("paste", alPegar);
    return () => window.removeEventListener("paste", alPegar);
  }, [etapa.tipo]);

  const leer = async () => {
    setError(null);
    setEtapa({ tipo: "leyendo", hechas: 0 });
    let movimientos: MovimientoLeido[];
    try {
      const textos = await reconocerTexto(imagenes, (hechas) => setEtapa({ tipo: "leyendo", hechas }));
      const lectura = unirCapturas(textos.map((t) => leerRegistro(t)));
      movimientos = lectura.movimientos;
      setDescartadas(lectura.descartadas);
    } catch (e) {
      setError(`No se pudieron leer las capturas: ${e instanceof Error ? e.message : String(e)}`);
      setEtapa({ tipo: "elegir" });
      return;
    }
    let repetidos = movimientos.map(() => false);
    if (movimientos.length) {
      try {
        repetidos = (await revisar.mutateAsync(movimientos.map(({ fecha, miembro, monto }) => ({ fecha, miembro, monto })))).repetidos;
      } catch {
        setError("No se pudo comprobar qué movimientos ya estaban registrados. Al guardar, el servidor igual se salta los repetidos.");
      }
    }
    setFilas(movimientos.map((m, i) => aFila(m, i, repetidos[i] ?? false)));
    setEtapa({ tipo: "revisar" });
  };

  const cambiar = (id: number, cambios: Partial<Fila>) =>
    setFilas((todas) => todas.map((f) => (f.id === id ? { ...f, ...cambios } : f)));

  const elegidas = filas.filter((f) => f.incluir);
  const movimientos = elegidas.map(aMovimiento);
  const invalidas = movimientos.filter((m) => m === null).length;
  const validos = movimientos.filter((m): m is MovimientoBanco => m !== null);
  const resumen = {
    depositos: validos.filter((m) => m.monto > 0).reduce((s, m) => s + m.monto, 0),
    retiros: validos.filter((m) => m.monto < 0).reduce((s, m) => s - m.monto, 0),
  };

  const registrar = async () => {
    if (invalidas || !elegidas.length) return;
    setError(null);
    try {
      const resultado = await importar.mutateAsync(validos);
      setEtapa({ tipo: "listo", ...resultado });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron registrar los movimientos");
    }
  };

  if (etapa.tipo === "listo") {
    return (
      <div className="pila">
        <p role="status" className="caja">
          {etapa.registrados === 1 ? "Se registró 1 movimiento." : `Se registraron ${etapa.registrados} movimientos.`}
          {etapa.repetidos > 0 && ` ${etapa.repetidos} ya estaban registrados y se saltaron.`}
        </p>
        <div className="fila">
          <button type="button" className="boton boton--primario" onClick={alTerminar}>Cerrar</button>
        </div>
      </div>
    );
  }

  if (etapa.tipo !== "revisar") {
    const leyendo = etapa.tipo === "leyendo";
    return (
      <div className="pila pila--grande">
        <ol className="pasos">
          <li>En el juego abre el registro del tesoro de plata del gremio y toma capturas de las filas.</li>
          <li className="pila">
            <label className="campo" htmlFor={idArchivo}><span>Capturas</span></label>
            <input
              id={idArchivo} type="file" accept="image/*" multiple disabled={leyendo}
              onChange={(e) => { agregar([...(e.target.files ?? [])]); e.target.value = ""; }}
            />
            <p className="campo__ayuda">
              También puedes pegarlas con Ctrl+V. Si se solapan no importa: las filas repetidas entre capturas cuentan una vez.
            </p>
            {imagenes.length > 0 && (
              <ul className="lista" aria-label="Capturas elegidas">
                {imagenes.map((imagen, i) => (
                  <li key={`${imagen.name}-${i}`} className="lista__fila">
                    <span className="lista__principal">{imagen.name}</span>
                    {!leyendo && (
                      <button
                        type="button" className="boton boton--chico boton--fantasma" aria-label={`Quitar ${imagen.name}`}
                        onClick={() => setImagenes((ya) => ya.filter((_, j) => j !== i))}
                      >
                        <Icono nombre="cerrar" tamano={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </li>
        </ol>
        {error && <p role="alert" className="caja caja--error">{error}</p>}
        {leyendo && (
          <div className="pila" role="status">
            <span>Leyendo captura {Math.min(Math.floor(etapa.hechas) + 1, imagenes.length)} de {imagenes.length}…</span>
            <progress max={imagenes.length} value={etapa.hechas} aria-label="Avance de la lectura" />
            <span className="campo__ayuda">La primera vez tarda un poco más: se baja el lector de texto.</span>
          </div>
        )}
        <div className="fila">
          <button type="button" className="boton boton--primario" disabled={!imagenes.length || leyendo} onClick={() => void leer()}>
            {leyendo ? "Leyendo…" : "Leer capturas"}
          </button>
        </div>
      </div>
    );
  }

  const repetidas = filas.filter((f) => f.repetido).length;
  const dudosas = filas.filter((f) => f.dudas.length && f.incluir).length;
  return (
    <div className="pila pila--grande">
      {filas.length === 0 ? (
        <p className="caja caja--aviso">No se encontró ninguna fila del registro en las capturas.</p>
      ) : (
        <>
          <p className="texto-2">
            Compara cada fila con la captura: la fecha y la hora van como las muestra el juego. {repetidas > 0 && `${repetidas} ya estaban registradas y quedan fuera. `}
            {dudosas > 0 && <strong className="aviso-texto">{dudosas} {dudosas === 1 ? "fila tiene" : "filas tienen"} algo que revisar.</strong>}
          </p>
          <div className="tabla-envoltorio">
            <table className="tabla tabla--compacta" aria-label="Movimientos leídos">
              <thead>
                <tr>
                  <th><span className="sr-only">Registrar</span></th>
                  <th>Fecha</th><th>Miembro</th><th>Tipo</th><th className="num">Monto</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id} className={f.incluir ? undefined : "tabla__fila--apagada"}>
                    <td>
                      <input
                        type="checkbox" checked={f.incluir} disabled={f.repetido}
                        aria-label={`Registrar el movimiento de ${f.miembro || "fila"} del ${f.fecha}`}
                        onChange={(e) => cambiar(f.id, { incluir: e.target.checked })}
                      />
                    </td>
                    <td>
                      <input className="tabla__entrada tabla__entrada--fecha" aria-label="Fecha" placeholder="11/29/2026 21:31" value={f.fecha} disabled={f.repetido}
                        onChange={(e) => cambiar(f.id, { fecha: e.target.value })} />
                    </td>
                    <td>
                      <input className="tabla__entrada" aria-label="Miembro" value={f.miembro} disabled={f.repetido}
                        onChange={(e) => cambiar(f.id, { miembro: e.target.value })} />
                      {f.repetido && <div><Insignia>Ya registrado</Insignia></div>}
                      {!f.repetido && f.dudas.map((d) => <div key={d} className="campo__ayuda aviso-texto">{d}</div>)}
                    </td>
                    <td>
                      <select className="tabla__entrada" aria-label="Tipo" value={f.deposito ? "deposito" : "retiro"} disabled={f.repetido}
                        onChange={(e) => cambiar(f.id, { deposito: e.target.value === "deposito" })}>
                        <option value="deposito">Depósito</option>
                        <option value="retiro">Retiro</option>
                      </select>
                    </td>
                    <td className="num">
                      {/* con separadores de miles, como en el juego, para compararlo de un vistazo */}
                      <input inputMode="numeric" className="tabla__entrada num" aria-label="Monto"
                        value={f.cantidad && plataCompleta(Number(f.cantidad))} disabled={f.repetido}
                        onChange={(e) => cambiar(f.id, { cantidad: e.target.value.replace(/\D/g, "") })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {descartadas.length > 0 && (
        <details>
          <summary className="texto-2">
            {descartadas.length === 1 ? "1 línea no se pudo leer" : `${descartadas.length} líneas no se pudieron leer`}
          </summary>
          <p className="campo__ayuda">Si alguna era un movimiento, regístralo a mano o vuelve a tomar esa captura más nítida.</p>
          <ul>{descartadas.map((d, i) => <li key={i} className="texto-2"><code>{d}</code></li>)}</ul>
        </details>
      )}

      {error && <p role="alert" className="caja caja--error">{error}</p>}
      {invalidas > 0 && (
        <p role="alert" className="caja caja--error">
          {invalidas === 1 ? "Una fila marcada tiene" : `${invalidas} filas marcadas tienen`} la fecha, el miembro o el monto vacíos o no válidos.
        </p>
      )}

      <div className="fila">
        <button
          type="button" className="boton boton--primario" disabled={!elegidas.length || invalidas > 0 || importar.isPending}
          onClick={() => void registrar()}
        >
          {importar.isPending
            ? "Registrando…"
            : elegidas.length === 0
              ? "Nada nuevo que registrar"
              : `Registrar ${elegidas.length} ${elegidas.length === 1 ? "movimiento" : "movimientos"}`}
        </button>
        <button type="button" className="boton boton--fantasma" onClick={() => { setFilas([]); setDescartadas([]); setEtapa({ tipo: "elegir" }); }}>
          Elegir otras capturas
        </button>
      </div>
      {elegidas.length > 0 && invalidas === 0 && (
        <p className="campo__ayuda">
          Entran <span title={plataCompleta(resumen.depositos)}>{plataCompleta(resumen.depositos)}</span> como ingresos y salen{" "}
          <span title={plataCompleta(resumen.retiros)}>{plataCompleta(resumen.retiros)}</span> como gastos (categoría «Otros»).
        </p>
      )}
    </div>
  );
}
