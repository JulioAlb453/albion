/**
 * Lee el texto que el reconocimiento de imágenes saca de una captura del registro del tesoro del
 * gremio. Cada fila del juego es "11/29/2026 21:31  Apaaricio  Retiro  [icono] -100,000".
 *
 * El reconocimiento no es perfecto: confunde el ícono de la plata con letras o números, se come
 * espacios y a veces lee mal una letra de la palabra "Depósito". Por eso aquí se toleran esos
 * errores y, cuando algo no cuadra, la fila se marca con una duda para revisarla a mano.
 */

export interface MovimientoLeido {
  /** ISO en UTC: la hora que muestra el juego es la del servidor. */
  fecha: string;
  miembro: string;
  /** Positivo: depósito; negativo: retiro. */
  monto: number;
  /** Lo que conviene revisar antes de guardar. Vacío si todo cuadra. */
  dudas: string[];
}

export interface Lectura {
  movimientos: MovimientoLeido[];
  /** Líneas con algo de texto que no se pudieron interpretar como una fila. */
  descartadas: string[];
}

const FECHA = /(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})\s*(\d{1,2})\s*[:.]?\s*(\d{2})(?!\d)/;
// Un monto al final de la línea: con separadores de miles (o sin ellos si es chico), signo y "k"/"m"
// opcionales. Si el ícono quedó pegado ("8983,700"), el patrón con separadores lo deja fuera.
const MONTO = /([-–—])?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)\s*([kKmM])?$/;
const BASURA_FINAL = /[^\dkKmM]+$/;

const sinAcentos = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function distancia(a: string, b: string): number {
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = fila[0]!;
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const arriba = fila[j]!;
      fila[j] = Math.min(fila[j]! + 1, fila[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = arriba;
    }
  }
  return fila[b.length]!;
}

/** La palabra que más se parece a "Depósito" o "Retiro", aunque esté mal leída. */
function buscarTipo(palabras: string[]): { indice: number; deposito: boolean } | null {
  let mejor: { indice: number; deposito: boolean; costo: number } | null = null;
  palabras.forEach((palabra, indice) => {
    const p = sinAcentos(palabra).replace(/[^a-z]/g, "");
    if (p.length < 4) return;
    for (const [modelo, deposito] of [["deposito", true], ["retiro", false]] as const) {
      const costo = distancia(p, modelo);
      if (costo <= 3 && (!mejor || costo < mejor.costo)) mejor = { indice, deposito, costo };
    }
  });
  return mejor;
}

function leerMonto(texto: string): { valor: number; negativo: boolean; aproximado: boolean } | null {
  const m = texto.replace(BASURA_FINAL, "").match(MONTO);
  if (!m) return null;
  const valor = Number(m[2]!.replace(/[.,]/g, ""));
  const multiplicador = m[3] ? (m[3].toLowerCase() === "k" ? 1_000 : 1_000_000) : 1;
  return { valor: valor * multiplicador, negativo: Boolean(m[1]), aproximado: Boolean(m[3]) };
}

function leerLinea(linea: string): MovimientoLeido | null {
  const f = linea.match(FECHA);
  if (!f) return null;
  const [, mes, dia, anio, hora, minuto] = f.map(Number) as number[];
  if (mes! < 1 || mes! > 12 || dia! < 1 || dia! > 31 || hora! > 23 || minuto! > 59) return null;
  const fecha = new Date(Date.UTC(anio!, mes! - 1, dia!, hora, minuto));
  if (fecha.getUTCDate() !== dia) return null; // 31 de noviembre y parecidos

  const resto = linea.slice(f.index! + f[0].length);
  const monto = leerMonto(resto);
  if (!monto || monto.valor === 0) return null;

  const dudas: string[] = [];
  const palabras = resto.trim().split(/\s+/);
  const tipo = buscarTipo(palabras);
  let deposito: boolean;
  if (tipo) {
    deposito = tipo.deposito;
    if (deposito && monto.negativo) dudas.push("Dice depósito pero el monto tiene signo menos");
  } else {
    deposito = !monto.negativo;
    dudas.push("No se leyó si es depósito o retiro");
  }
  if (monto.aproximado) dudas.push("El juego muestra este monto redondeado: escribe la cifra exacta si la conoces");

  // Antes del nombre a veces quedan restos sueltos ("1 CHAINCITO", "— Apaaricio").
  const antes = tipo ? palabras.slice(0, tipo.indice) : palabras.slice(0, 1);
  while (antes.length > 1 && /^(\d{1,2}|[^\p{L}\p{N}]+)$/u.test(antes[0]!)) antes.shift();
  const miembro = antes
    .join(" ")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}_]+$/gu, "");
  if (!miembro) dudas.push("No se leyó el nombre del miembro");

  return { fecha: fecha.toISOString(), miembro, monto: deposito ? monto.valor : -monto.valor, dudas };
}

/**
 * El registro va del más nuevo al más viejo. Una fecha que rompe ese orden contra la mayoría de
 * las demás filas casi seguro está mal leída (un 3 que se leyó como 2, por ejemplo).
 */
function marcarFueraDeOrden(movimientos: MovimientoLeido[]): void {
  const n = movimientos.length;
  movimientos.forEach((m, i) => {
    let choques = 0;
    movimientos.forEach((otro, j) => {
      if ((j < i && otro.fecha < m.fecha) || (j > i && otro.fecha > m.fecha)) choques++;
    });
    if (choques > 0 && (n <= 3 || choques > (n - 1) / 2)) {
      m.dudas.push("La fecha no sigue el orden de las demás filas: revisa el día y la hora");
    }
  });
}

export function leerRegistro(texto: string, ahora = new Date()): Lectura {
  const movimientos: MovimientoLeido[] = [];
  const descartadas: string[] = [];
  const limite = new Date(ahora.getTime() + 24 * 3_600_000).toISOString();
  for (const linea of texto.split(/\r?\n/)) {
    if (!linea.trim()) continue;
    const leido = leerLinea(linea);
    if (!leido) {
      if (linea.trim().length > 4) descartadas.push(linea.trim());
      continue;
    }
    if (leido.fecha > limite) leido.dudas.push("La fecha está en el futuro: revisa el día");
    movimientos.push(leido);
  }
  marcarFueraDeOrden(movimientos);
  return { movimientos, descartadas };
}

const clave = (m: MovimientoLeido) => `${m.fecha}|${m.monto}`;

/**
 * Junta varias capturas que pueden solaparse (al bajar por el registro se repiten filas).
 * Una fila idéntica que aparece en dos capturas cuenta una vez; dos idénticas dentro de la misma
 * captura son dos movimientos de verdad. Queda del más nuevo al más viejo.
 */
export function unirCapturas(lecturas: Lectura[]): Lectura {
  const elegidos = new Map<string, MovimientoLeido[]>();
  const origen = new Map<MovimientoLeido, number>();
  lecturas.forEach((lectura, captura) => {
    const porClave = new Map<string, MovimientoLeido[]>();
    for (const m of lectura.movimientos) porClave.set(clave(m), [...(porClave.get(clave(m)) ?? []), m]);
    for (const [k, filas] of porClave) {
      const ya = elegidos.get(k) ?? [];
      if (filas.length <= ya.length) continue;
      const nuevas = filas.slice(ya.length);
      for (const m of nuevas) origen.set(m, captura);
      elegidos.set(k, [...ya, ...nuevas]);
    }
  });

  const movimientos = [...elegidos.values()].flat().sort((a, b) => b.fecha.localeCompare(a.fecha));
  // Si dos capturas leyeron distinto el monto de una misma fila, quedan dos filas casi iguales.
  for (const m of movimientos) {
    const gemela = movimientos.find(
      (otro) => otro !== m && otro.fecha === m.fecha && otro.monto !== m.monto && origen.get(otro) !== origen.get(m)
        && Math.sign(otro.monto) === Math.sign(m.monto),
    );
    if (gemela) m.dudas = [...m.dudas, "Otra captura leyó otro monto a la misma hora: puede ser la misma fila mal leída"];
  }
  return { movimientos, descartadas: lecturas.flatMap((l) => l.descartadas) };
}
