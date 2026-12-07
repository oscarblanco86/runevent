import { describe, expect, it } from "vitest";
import {
  ageOn,
  contrastRatio,
  distanceFrom,
  formatTime,
  hrMaxTanaka,
  karvonen,
  karvonenZones,
  paceFrom,
  parseTime,
  riegel,
  splits,
  timeFor,
  timeForVo2max,
  vo2maxEstimate,
} from "../src/lib/calc";
import { event } from "../src/data/event";

const t = parseTime;

describe("parseTime / formatTime", () => {
  it("lee mm:ss y h:mm:ss", () => {
    expect(t("5:30")).toBe(330);
    expect(t("1:30:00")).toBe(5400);
    expect(t("45")).toBe(45);
  });
  it("rechaza formatos inválidos", () => {
    expect(t("5:75")).toBeNaN();
    expect(t("abc")).toBeNaN();
    expect(t("")).toBeNaN();
  });
  it("formatea", () => {
    expect(formatTime(330)).toBe("5:30");
    expect(formatTime(5400)).toBe("1:30:00");
    expect(formatTime(3599.6)).toBe("1:00:00");
  });
});

describe("ritmo / tiempo / distancia", () => {
  it("10 km en 50:00 → 5:00 /km", () => expect(paceFrom(t("50:00"), 10)).toBe(300));
  it("5:00 /km × 21.0975 km → 1:45:29", () => expect(formatTime(timeFor(300, 21.0975))).toBe("1:45:29"));
  it("1:00:00 a 6:00 /km → 10 km", () => expect(distanceFrom(3600, 360)).toBe(10));
});

describe("Riegel", () => {
  it("5K en 20:00 → 10K en 41:42", () => expect(formatTime(riegel(1200, 5, 10))).toBe("41:42"));
  it("misma distancia → mismo tiempo", () => expect(riegel(1500, 10, 10)).toBe(1500));
  it("10K en 50:00 → 21.0975K en 1:50:19", () =>
    expect(formatTime(riegel(3000, 10, 21.0975))).toBe("1:50:19"));
});

describe("splits", () => {
  it("ritmo constante: 10K en 50:00 → 10 parciales de 5:00", () => {
    const s = splits(3000, 10);
    expect(s).toHaveLength(10);
    s.forEach((r) => expect(r.split).toBeCloseTo(300, 6));
  });
  it("el tiempo total siempre es el tiempo meta (incluye km parcial final)", () => {
    const s = splits(t("1:45:00"), 21.0975, 2);
    expect(s).toHaveLength(22);
    expect(s.at(-1)!.km).toBeCloseTo(21.0975, 4);
    expect(s.at(-1)!.cumulative).toBeCloseTo(6300, 6);
  });
  it("segunda mitad más rápida: primer km más lento que el último completo", () => {
    const s = splits(3000, 10, 3);
    expect(s[0].split).toBeCloseTo(309, 6);
    expect(s[9].split).toBeCloseTo(291, 6);
  });
});

describe("Karvonen", () => {
  it("FCmáx 190, reposo 60, 70 % → 151", () => expect(karvonen(190, 60, 0.7)).toBe(151));
  it("zonas contiguas, sin huecos", () => {
    const z = karvonenZones(190, 60);
    for (let i = 1; i < z.length; i++) expect(z[i].min).toBe(z[i - 1].max);
    expect(z[4].max).toBe(190);
  });
  it("Tanaka: 40 años → 180", () => expect(hrMaxTanaka(40)).toBe(180));
});

// Referencia: tablas de equivalencias de "Daniels' Running Formula" (J. Daniels, 3.ª ed.).
// Cada tiempo de la tabla corresponde a un índice entero; la fórmula debe
// devolver ese valor con un margen de ±0.3.
describe("VO2máx estimado (Daniels y Gilbert)", () => {
  const table: [number, number, string][] = [
    [40, 5000, "24:08"],
    [40, 10000, "50:03"],
    [40, 21097.5, "1:50:59"],
    [40, 42195, "3:49:45"],
    [50, 5000, "19:57"],
    [50, 10000, "41:21"],
    [50, 21097.5, "1:31:35"],
    [50, 42195, "3:10:49"],
    [55, 5000, "18:22"],
    [55, 10000, "38:06"],
    [55, 21097.5, "1:24:18"],
    [55, 42195, "2:56:01"],
    [60, 5000, "17:03"],
    [60, 10000, "35:22"],
    [60, 21097.5, "1:18:09"],
    [60, 42195, "2:43:25"],
  ];
  it.each(table)("índice %i ↔ %i m en %s", (expected, dist, time) => {
    expect(Math.abs(vo2maxEstimate(dist, t(time)) - expected)).toBeLessThan(0.3);
  });
  it("timeForVo2max es la inversa de vo2maxEstimate", () => {
    const v = vo2maxEstimate(10000, 2700);
    expect(timeForVo2max(v, 10000)).toBeCloseTo(2700, 3);
  });
});

describe("utilidades", () => {
  it("edad cumplida el día de la carrera", () => {
    expect(ageOn("2009-03-14", "2027-03-14T05:30:00-06:00")).toBe(18);
    expect(ageOn("2009-03-15", "2027-03-14T05:30:00-06:00")).toBe(17);
  });
  it("contraste WCAG conocido: negro sobre blanco = 21", () =>
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5));
});

// Si alguien recolorea el evento, estas pruebas avisan si rompe el contraste AA.
describe("colores del evento (AA, texto normal ≥ 4.5)", () => {
  const c = event.colors;
  it.each([
    ["onPrimary/primary", c.onPrimary, c.primary],
    ["onAccent/accent", c.onAccent, c.accent],
    ["ink/paper", c.ink, c.paper],
    ["ink/surface", c.ink, c.surface],
    ["muted/paper", c.muted, c.paper],
    ["muted/surface", c.muted, c.surface],
    ["primary/paper", c.primary, c.paper],
    ["accent/ink (franja comercial)", c.accent, c.ink],
  ])("%s", (_n, fg, bg) => expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5));
});
