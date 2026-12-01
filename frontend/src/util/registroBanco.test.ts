import { leerRegistro, unirCapturas, type MovimientoLeido } from "./registroBanco";

// Líneas tal como las devolvió el reconocimiento de imágenes con capturas reales del juego.
const CAPTURA = `11/29/2026 19:41 CHAINCITO Retiro 4 -408,837
11/29/2026 19:25  YO23 Depósito dl 995,943
11/29/2026 19:04  CHAINCITO Retiro :4 -194,000
11/29/2026 18:59 CHAINCITO Retiro 4% -100,000
11/29/2026 06:48 YO23 Depósito 1! 2,880,006 |
—T E 7 Noedagel recam rs Ly Vopartis de brian nuca “a
11/29/2026 06:34 Apaaricio Depósito 4 1,920,000 y`;

const HOY = new Date("2026-11-30T12:00:00Z");
const leer = (texto: string) => leerRegistro(texto, HOY);
const una = (linea: string): MovimientoLeido => {
  const { movimientos } = leer(linea);
  expect(movimientos).toHaveLength(1);
  return movimientos[0]!;
};

describe("leerRegistro", () => {
  it("lee fecha (hora del juego, UTC), miembro y monto con signo", () => {
    const { movimientos, descartadas } = leer(CAPTURA);
    expect(movimientos.map((m) => [m.fecha, m.miembro, m.monto])).toEqual([
      ["2026-11-29T19:41:00.000Z", "CHAINCITO", -408_837],
      ["2026-11-29T19:25:00.000Z", "YO23", 995_943],
      ["2026-11-29T19:04:00.000Z", "CHAINCITO", -194_000],
      ["2026-11-29T18:59:00.000Z", "CHAINCITO", -100_000],
      ["2026-11-29T06:48:00.000Z", "YO23", 2_880_006],
      ["2026-11-29T06:34:00.000Z", "Apaaricio", 1_920_000],
    ]);
    expect(movimientos.every((m) => m.dudas.length === 0)).toBe(true);
    expect(descartadas).toEqual(["—T E 7 Noedagel recam rs Ly Vopartis de brian nuca “a"]);
  });

  it("aguanta la palabra del tipo mal leída", () => {
    expect(una("11/27/2026 01:48 YO23 Denásiro 2 1.148.400 l").monto).toBe(1_148_400);
    expect(una("11/28/2026 07:14 Apagricio REeDTO 1,090,030").monto).toBe(-1_090_030);
    expect(una("11/28/2026 18:19 CHAINCITO Retire 536,625").monto).toBe(-536_625);
  });

  it("el ícono leído como letras no cambia el tipo", () => {
    // "di" y "de" son el ícono de la plata; manda la palabra Retiro/Depósito
    expect(una("11/28/2026 02:22  Apaaricio Retiro di -1,436,015").monto).toBe(-1_436_015);
    expect(una("11/28/2026 02:00 Apaaricio Depósito de 1,498,723").monto).toBe(1_498_723);
  });

  it("el ícono pegado al número no se suma a la cifra", () => {
    expect(una("11/30/2026 00:41 CHAINCITO Retiro 45-167,995").monto).toBe(-167_995);
    expect(una("11/30/2026 02:52 Y023 Depósito 8983,700").monto).toBe(983_700);
  });

  it("acepta la hora sin dos puntos y la fecha pegada a la hora", () => {
    expect(una("11/30/2026 0035 — Apaaricio Retiro 2 -1,578,056").fecha).toBe("2026-11-30T00:35:00.000Z");
    expect(una("11/29/202622:12 - CHAINCITO Retiro 45 -205,278").fecha).toBe("2026-11-29T22:12:00.000Z");
  });

  it("quita los restos sueltos delante del nombre", () => {
    expect(una("11/29/2026 22:32 1 CHAINCITO Retiro 8-451,362").miembro).toBe("CHAINCITO");
    expect(una("11/30/2026 0035 — Apaaricio Retiro 2 -1,578,056").miembro).toBe("Apaaricio");
    expect(una("11/28/2026 07:29 4dr1p4n Depósito 26,000").miembro).toBe("4dr1p4n");
  });

  it("un monto redondeado (13,296 k) se multiplica y queda en duda", () => {
    const m = una("11/29/2026 19:09 YO23 Depósito £ 13,296 k");
    expect(m.monto).toBe(13_296_000);
    expect(m.dudas).toEqual([expect.stringMatching(/redondeado/)]);
  });

  it("sin la palabra del tipo usa el signo y lo marca", () => {
    const m = una("11/28/2026 15:28 CHAINCITO xx -594,425");
    expect(m.monto).toBe(-594_425);
    expect(m.dudas).toEqual([expect.stringMatching(/depósito o retiro/)]);
  });

  it("descarta fechas imposibles", () => {
    expect(leer("11/31/2026 10:00 Ana Depósito 5,000").movimientos).toEqual([]);
    expect(leer("13/01/2026 10:00 Ana Depósito 5,000").movimientos).toEqual([]);
  });

  it("marca la fecha que rompe el orden del registro", () => {
    const { movimientos } = leer(`11/20/2026 02:52 Y023 Depósito 983,700
11/30/2026 01:37 PuerkoBiejo Depósito 96,000
11/30/2026 01:31 Apaaricio Retiro -80,000
11/30/2026 00:41 CHAINCITO Retiro -167,995
11/30/2026 00:40 CHAINCITO Retiro -249,730`);
    expect(movimientos.map((m) => m.dudas.length > 0)).toEqual([true, false, false, false, false]);
  });

  it("marca las fechas en el futuro", () => {
    expect(una("12/25/2026 10:00 Ana Depósito 5,000").dudas).toEqual([expect.stringMatching(/futuro/)]);
  });
});

describe("unirCapturas", () => {
  const A = leer(`11/29/2026 19:41 CHAINCITO Retiro -408,837
11/29/2026 19:25 Y023 Depósito 995,943`);
  const B = leer(`11/29/2026 19:25 Y023 Depósito 995,943
11/29/2026 19:04 CHAINCITO Retiro -194,000`);

  it("lo que se repite entre capturas cuenta una vez", () => {
    expect(unirCapturas([B, A]).movimientos.map((m) => m.monto)).toEqual([-408_837, 995_943, -194_000]);
  });

  it("dos filas idénticas dentro de una captura son dos movimientos", () => {
    const doble = leer(`11/28/2026 03:15 Y023 Depósito 341,000
11/28/2026 03:15 Y023 Depósito 341,000`);
    expect(unirCapturas([doble, leer("11/28/2026 03:15 Y023 Depósito 341,000")]).movimientos).toHaveLength(2);
  });

  it("avisa si dos capturas leyeron distinto la misma fila", () => {
    const otra = leer("11/29/2026 19:25 Y023 Depósito 995,948");
    const { movimientos } = unirCapturas([A, otra]);
    const dudosas = movimientos.filter((m) => m.dudas.some((d) => /otra captura/i.test(d)));
    expect(dudosas.map((m) => m.monto).sort()).toEqual([995_943, 995_948]);
  });
});
