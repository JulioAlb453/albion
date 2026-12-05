import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { CampoPlata } from "./CampoPlata";

function Prueba({ alCambiar }: { alCambiar: (v: string) => void }) {
  const [valor, setValor] = useState("");
  return <CampoPlata aria-label="Monto" value={valor} onChange={(v) => { setValor(v); alCambiar(v); }} />;
}

describe("CampoPlata", () => {
  it("separa las cifras al escribir y entrega solo los dígitos", async () => {
    const alCambiar = vi.fn();
    render(<Prueba alCambiar={alCambiar} />);
    await userEvent.type(screen.getByLabelText("Monto"), "1234567");
    expect(screen.getByLabelText("Monto")).toHaveValue("1,234,567");
    expect(alCambiar).toHaveBeenLastCalledWith("1234567");
  });

  it("ignora lo que no es número y se puede borrar", async () => {
    render(<Prueba alCambiar={vi.fn()} />);
    const campo = screen.getByLabelText("Monto");
    await userEvent.type(campo, "1a,2.5-0");
    expect(campo).toHaveValue("1,250");
    await userEvent.clear(campo);
    expect(campo).toHaveValue("");
  });

  /** Escribe "11000" y deja el cursor en esa posición del texto ya formateado ("11,000"). */
  async function conCursor(posicion: number, teclas: string, inicial = "11000") {
    const alCambiar = vi.fn();
    render(<Prueba alCambiar={alCambiar} />);
    const campo = screen.getByLabelText<HTMLInputElement>("Monto");
    await userEvent.type(campo, inicial);
    await userEvent.type(campo, teclas, { initialSelectionStart: posicion, initialSelectionEnd: posicion });
    return { campo, alCambiar };
  }

  it("se puede cambiar un dígito de en medio sin que el cursor salte al final", async () => {
    // 11,0|00 -> borrar el 0 de la izquierda y escribir "12": el cursor se queda donde estaba
    const { campo } = await conCursor(4, "{Backspace}12");
    expect(campo).toHaveValue("111,200");
    expect(campo.selectionStart).toBe(5);
  });

  it("de 11,000 a 11,010 tocando solo un dígito", async () => {
    const { campo, alCambiar } = await conCursor(4, "{Delete}1");
    expect(campo).toHaveValue("11,010");
    expect(alCambiar).toHaveBeenLastCalledWith("11010");
  });

  it("borrar sobre una coma borra el dígito vecino", async () => {
    const atras = await conCursor(3, "{Backspace}");
    expect(atras.campo).toHaveValue("1,000");
    expect(atras.campo.selectionStart).toBe(1);
  });

  it("suprimir sobre una coma borra el dígito siguiente", async () => {
    const { campo } = await conCursor(2, "{Delete}");
    expect(campo).toHaveValue("1,100");
  });

  it("al cambiar el primer dígito de un millón los ceros no desaparecen", async () => {
    const { campo } = await conCursor(1, "{Backspace}2", "1000000");
    expect(campo).toHaveValue("2,000,000");
  });

  it("una letra en medio no mueve el cursor", async () => {
    const { campo } = await conCursor(1, "a");
    expect(campo).toHaveValue("11,000");
    expect(campo.selectionStart).toBe(1);
  });
});
