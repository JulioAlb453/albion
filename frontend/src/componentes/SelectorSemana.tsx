import { etiquetaSemana, hoyServidor, lunesDe, moverSemanas } from "../util/semana";

/** Flechas para moverse de semana (lunes a domingo, hora del servidor) y volver a la actual. */
export function SelectorSemana({ semana, alCambiar }: { semana: string; alCambiar: (lunes: string) => void }) {
  const actual = lunesDe(hoyServidor());
  const esActual = semana === actual;
  return (
    <div className="semana">
      <button type="button" className="boton boton--fantasma boton--icono" aria-label="Semana anterior" onClick={() => alCambiar(moverSemanas(semana, -1))}>
        <span aria-hidden="true">‹</span>
      </button>
      <div className="semana__titulo">
        <strong>{etiquetaSemana(semana)}</strong>
        <span className="texto-3">{esActual ? "Semana actual" : "Lunes a domingo, hora del servidor"}</span>
      </div>
      <button type="button" className="boton boton--fantasma boton--icono" aria-label="Semana siguiente" onClick={() => alCambiar(moverSemanas(semana, 1))}>
        <span aria-hidden="true">›</span>
      </button>
      {!esActual && (
        <button type="button" className="boton boton--chico" onClick={() => alCambiar(actual)}>Ir a la actual</button>
      )}
    </div>
  );
}
