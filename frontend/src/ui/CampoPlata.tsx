import type { InputHTMLAttributes } from "react";
import { plataCompleta } from "../util/formato";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max" | "step"> {
  /** Solo dígitos, como lo guardan los formularios ("1234567"). */
  value: string;
  onChange: (digitos: string) => void;
}

/**
 * Campo de plata que va separando las cifras al escribir (1,234,567) para ver de un vistazo si
 * se coló un cero de más. Entrega solo los dígitos: lo que no es número se ignora.
 */
export function CampoPlata({ value, onChange, ...resto }: Props) {
  const digitos = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return (
    <input
      {...resto}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={`num ${resto.className ?? ""}`.trim()}
      value={digitos && plataCompleta(Number(digitos))}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
    />
  );
}
