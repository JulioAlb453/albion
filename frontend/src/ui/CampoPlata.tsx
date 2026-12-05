import type { ChangeEvent, FocusEvent, InputHTMLAttributes } from "react";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max" | "step"> {
  /** Solo dígitos, como lo guardan los formularios ("1234567"). */
  value: string;
  onChange: (digitos: string) => void;
}

const soloDigitos = (texto: string) => texto.replace(/\D/g, "");
/** Agrupa de tres en tres sin convertir a número, para no perder ceros a media edición. */
const agrupar = (digitos: string) => digitos.replace(/\B(?=(\d{3})+$)/g, ",");

/** Posición en el texto agrupado que deja `cuantos` dígitos a la izquierda. */
function posicionTras(texto: string, cuantos: number): number {
  let posicion = 0;
  for (let vistos = 0; vistos < cuantos && posicion < texto.length; posicion++) {
    if (texto[posicion] !== ",") vistos++;
  }
  return posicion;
}

/**
 * Campo de plata que va separando las cifras al escribir (1,234,567) para ver de un vistazo si
 * se coló un cero de más. Se puede corregir cualquier dígito: el cursor se queda donde estaba.
 * Entrega solo los dígitos: lo que no es número se ignora.
 */
export function CampoPlata({ value, onChange, onBlur, className, ...resto }: Props) {
  const actual = soloDigitos(value);

  function alEscribir(e: ChangeEvent<HTMLInputElement>) {
    const campo = e.target;
    const cursor = campo.selectionStart ?? campo.value.length;
    let digitos = soloDigitos(campo.value);
    let aLaIzquierda = soloDigitos(campo.value.slice(0, cursor)).length;

    // Si lo único borrado fue una coma, se borra el dígito de al lado.
    const borrado = (e.nativeEvent as InputEvent).inputType;
    if (digitos === actual && campo.value.length < agrupar(actual).length) {
      if (borrado === "deleteContentBackward" && aLaIzquierda > 0) {
        aLaIzquierda--;
        digitos = digitos.slice(0, aLaIzquierda) + digitos.slice(aLaIzquierda + 1);
      } else if (borrado === "deleteContentForward") {
        digitos = digitos.slice(0, aLaIzquierda) + digitos.slice(aLaIzquierda + 1);
      }
    }

    // Se escribe ya agrupado en el campo para colocar el cursor antes de que React lo repinte.
    const texto = agrupar(digitos);
    campo.value = texto;
    const posicion = posicionTras(texto, aLaIzquierda);
    campo.setSelectionRange(posicion, posicion);
    onChange(digitos);
  }

  function alSalir(e: FocusEvent<HTMLInputElement>) {
    const sinCerosDelante = actual.replace(/^0+(?=\d)/, "");
    if (sinCerosDelante !== actual) onChange(sinCerosDelante);
    onBlur?.(e);
  }

  return (
    <input
      {...resto}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={`num ${className ?? ""}`.trim()}
      value={agrupar(actual)}
      onChange={alEscribir}
      onBlur={alSalir}
    />
  );
}
