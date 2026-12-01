/**
 * Reconocimiento de texto en el navegador, con Tesseract. Se carga solo al usarlo: el motor y el
 * idioma pesan varios MB y se bajan de un CDN la primera vez (después quedan en caché).
 */

/** Al doble de tamaño y en grises el texto del juego se lee mucho mejor (medido con capturas reales). */
async function preparar(imagen: Blob): Promise<HTMLCanvasElement> {
  const mapa = await createImageBitmap(imagen);
  const lienzo = document.createElement("canvas");
  lienzo.width = mapa.width * 2;
  lienzo.height = mapa.height * 2;
  const ctx = lienzo.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.filter = "grayscale(1)";
  ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  mapa.close();
  return lienzo;
}

/** El texto de cada imagen, en orden. `alAvanzar` recibe cuántas van leídas (con fracción). */
export async function reconocerTexto(imagenes: Blob[], alAvanzar: (hechas: number) => void): Promise<string[]> {
  const { createWorker, PSM } = await import("tesseract.js");
  let actual = 0;
  const worker = await createWorker("spa", undefined, {
    logger: (m) => {
      if (m.status === "recognizing text") alAvanzar(actual + m.progress);
    },
  });
  try {
    // Cada fila del registro es una línea: leer la imagen como un bloque de texto uniforme.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const textos: string[] = [];
    for (const imagen of imagenes) {
      const { data } = await worker.recognize(await preparar(imagen));
      textos.push(data.text);
      actual++;
      alAvanzar(actual);
    }
    return textos;
  } finally {
    await worker.terminate();
  }
}
