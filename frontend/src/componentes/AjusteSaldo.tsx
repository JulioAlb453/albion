import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAjustarSaldo, useAjustes, useEliminarAjuste } from "../api/consultas";
import { useAvisos } from "../ui/Avisos";
import { Icono } from "../ui/Icono";
import { Paginacion, usePaginacion } from "../ui/Paginacion";
import { fechaHora, plataCompleta, plataCorta, signo } from "../util/formato";
import { CargaFallida } from "./CargaFallida";

/**
 * Pone el saldo en lo que de verdad muestra el tesoro del gremio en el juego. Se guarda la
 * diferencia con lo calculado, para cubrir movimientos que no se registraron.
 */
export function AjusteSaldo({ calculado, alTerminar }: { calculado: number; alTerminar: () => void }) {
  const [real, setReal] = useState("");
  const [nota, setNota] = useState("");
  const ajustar = useAjustarSaldo();
  const { avisar } = useAvisos();

  const numero = Number(real);
  const formatoValido = real !== "" && Number.isInteger(numero) && numero >= 0;
  const diferencia = formatoValido ? numero - calculado : 0;
  const valido = formatoValido && diferencia !== 0;

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (!valido) return;
    ajustar.mutate(
      { saldo_real: numero, nota: nota.trim() },
      {
        onSuccess: () => {
          avisar("Saldo ajustado", "exito");
          alTerminar();
        },
      },
    );
  };

  return (
    <div className="pila pila--grande">
      <form className="formulario" onSubmit={enviar}>
        <div>
          <p className="texto-2">Saldo calculado ahora</p>
          <p className="lista__titulo" title={plataCompleta(calculado)}>{plataCorta(calculado)}</p>
        </div>
        <label className="campo">
          <span>Saldo real en el juego</span>
          <input type="number" min={0} step={1} inputMode="numeric" placeholder="171568000" value={real} onChange={(e) => setReal(e.target.value)} />
          <span className="campo__ayuda">
            {!formatoValido
              ? "Lo que marca el tesoro de plata del gremio, en plata exacta."
              : diferencia === 0
                ? "Ya coincide con el saldo calculado: no hay nada que ajustar."
                : (
                  <>
                    <span className={diferencia > 0 ? "positivo" : "negativo"}>{signo(diferencia)}</span>{" "}
                    {diferencia > 0 ? "se sumarán" : "se restarán"} al saldo. No cuenta como ingreso ni gasto.
                  </>
                )}
          </span>
        </label>
        <label className="campo">
          <span>Nota (opcional)</span>
          <input type="text" maxLength={200} placeholder="Por qué no cuadraba" value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
        {ajustar.isError && <p role="alert" className="caja caja--error">{ajustar.error.message}</p>}
        <div>
          <button type="submit" className="boton boton--primario boton--grande" disabled={!valido || ajustar.isPending}>
            {ajustar.isPending ? "Guardando…" : "Guardar ajuste"}
          </button>
        </div>
      </form>
      <HistorialAjustes />
    </div>
  );
}

function HistorialAjustes() {
  const ajustes = useAjustes();
  const eliminar = useEliminarAjuste();
  const { avisar } = useAvisos();
  const [confirmando, setConfirmando] = useState<number | null>(null);

  useEffect(() => {
    if (confirmando === null) return;
    const temporizador = setTimeout(() => setConfirmando(null), 4_000);
    return () => clearTimeout(temporizador);
  }, [confirmando]);

  const borrar = (id: number) => {
    if (confirmando !== id) return setConfirmando(id);
    eliminar.mutate(id, {
      onSuccess: () => avisar("Ajuste eliminado", "exito"),
      onError: (error) => avisar(error.message, "error"),
    });
    setConfirmando(null);
  };

  // lo más reciente arriba
  const filas = useMemo(() => [...(ajustes.data ?? [])].reverse(), [ajustes.data]);
  const { visibles, paginacion } = usePaginacion(filas);

  if (ajustes.isError) {
    return <CargaFallida que="los ajustes" error={ajustes.error} alReintentar={() => void ajustes.refetch()} />;
  }
  if (!ajustes.isSuccess || filas.length === 0) return null;
  return (
    <section>
      <p className="lista__titulo">Ajustes anteriores</p>
      <ul className="lista">
        {visibles.map((a) => (
          <li key={a.id} className="lista__fila">
            <span className="lista__principal tabla__objeto">
              <strong className={a.diferencia > 0 ? "positivo" : "negativo"}>{signo(a.diferencia)}</strong>
              <span className="lista__detalle">
                {fechaHora(a.fecha)} · quedó en {plataCorta(a.saldo_real)}
              </span>
              {a.nota && <span className="lista__detalle">{a.nota}</span>}
            </span>
            <button
              type="button"
              className={`boton boton--chico ${confirmando === a.id ? "boton--peligro" : "boton--fantasma"}`}
              aria-label={confirmando === a.id ? "Confirmar eliminación" : "Eliminar ajuste"}
              onClick={() => borrar(a.id)}
            >
              {confirmando === a.id ? "¿Seguro?" : <Icono nombre="borrar" tamano={16} />}
            </button>
          </li>
        ))}
      </ul>
      <Paginacion {...paginacion} />
    </section>
  );
}
