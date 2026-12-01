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
});
