// Fórmulas de las calculadoras. Funciones puras, sin DOM: se prueban en tests/calc.test.ts.
// Todas las salidas son ESTIMACIONES orientativas.

/** Convierte "mm:ss" o "h:mm:ss" a segundos. Devuelve NaN si el formato no es válido. */
export function parseTime(input: string): number {
  const s = input.trim();
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(s)) return NaN;
  const parts = s.split(":").map(Number);
  if (parts.slice(1).some((p) => p >= 60)) return NaN;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

/** Formatea segundos como "h:mm:ss" o "m:ss". Redondea al segundo. */
export function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "—";
  const t = Math.round(totalSeconds);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Ritmo en segundos por km. */
export const paceFrom = (timeSec: number, distKm: number) => timeSec / distKm;
/** Tiempo total en segundos. */
export const timeFor = (paceSecPerKm: number, distKm: number) => paceSecPerKm * distKm;
/** Distancia en km. */
export const distanceFrom = (timeSec: number, paceSecPerKm: number) => timeSec / paceSecPerKm;

/** Fórmula de Riegel: T2 = T1 × (D2 / D1)^exp. */
export function riegel(t1Sec: number, d1Km: number, d2Km: number, exponent = 1.06): number {
  return t1Sec * Math.pow(d2Km / d1Km, exponent);
}

/**
 * Parciales por km para un tiempo meta.
 * `negativePct` = 0 → ritmo constante. Con p. ej. 2, la primera mitad va un 2 %
 * más lenta que el ritmo medio y la segunda un 2 % más rápida (mismo tiempo total).
 */
export function splits(goalSec: number, distKm: number, negativePct = 0) {
  const avg = goalSec / distKm;
  const k = negativePct / 100;
  const half = distKm / 2;
  const p1 = avg * (1 + k);
  const p2 = avg * (1 - k);
  // Tiempo acumulado al llegar a la distancia x.
  const at = (x: number) => (x <= half ? x * p1 : half * p1 + (x - half) * p2);
  const rows: { km: number; split: number; cumulative: number; pace: number }[] = [];
  let prev = 0;
  for (let km = 1; prev < distKm - 1e-9; km++) {
    const x = Math.min(km, distKm);
    const segment = x - prev;
    const split = at(x) - at(prev);
    rows.push({ km: Number(x.toFixed(4)), split, cumulative: at(x), pace: split / segment });
    prev = x;
  }
  return rows;
}

/** FC máxima estimada por edad (Tanaka, 2001): 208 − 0.7 × edad. Aproximada. */
export const hrMaxTanaka = (age: number) => 208 - 0.7 * age;

/** Karvonen: objetivo = (FCmáx − FCreposo) × intensidad + FCreposo. `intensity` en 0–1. */
export const karvonen = (hrMax: number, hrRest: number, intensity: number) =>
  (hrMax - hrRest) * intensity + hrRest;

export const hrZones = [
  { id: 1, name: "Z1 Recuperación", from: 0.5, to: 0.6 },
  { id: 2, name: "Z2 Aeróbico suave", from: 0.6, to: 0.7 },
  { id: 3, name: "Z3 Tempo", from: 0.7, to: 0.8 },
  { id: 4, name: "Z4 Umbral", from: 0.8, to: 0.9 },
  { id: 5, name: "Z5 VO2máx", from: 0.9, to: 1.0 },
] as const;

/** Zonas en ppm, redondeadas y sin huecos entre una zona y la siguiente. */
export function karvonenZones(hrMax: number, hrRest: number) {
  return hrZones.map((z) => ({
    ...z,
    min: Math.round(karvonen(hrMax, hrRest, z.from)),
    max: Math.round(karvonen(hrMax, hrRest, z.to)),
  }));
}

/** Coste de oxígeno (ml/kg/min) a la velocidad v en m/min (Daniels y Gilbert). */
export const vo2AtVelocity = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;

/** Fracción del VO2máx sostenible durante t minutos (Daniels y Gilbert). */
export const pctVo2Max = (tMin: number) =>
  0.8 + 0.1894393 * Math.exp(-0.012778 * tMin) + 0.2989558 * Math.exp(-0.1932605 * tMin);

/** VO2máx estimado (ml/kg/min) a partir de un resultado: distancia en metros y tiempo en segundos. */
export function vo2maxEstimate(distanceM: number, timeSec: number): number {
  const tMin = timeSec / 60;
  const v = distanceM / tMin;
  return vo2AtVelocity(v) / pctVo2Max(tMin);
}

/** Tiempo (s) equivalente en otra distancia para un VO2máx estimado dado (bisección sobre vo2maxEstimate()). */
export function timeForVo2max(target: number, distanceM: number): number {
  let lo = 60; // 1 min
  let hi = 60 * 60 * 10; // 10 h
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    // A mayor tiempo, menor VO2máx estimado.
    if (vo2maxEstimate(distanceM, mid) > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Contraste WCAG 2.x entre dos colores hex (#rrggbb). */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = hex.replace("#", "");
    const [r, g, bl] = [0, 2, 4].map((i) => {
      const c = parseInt(n.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Edad cumplida en una fecha de referencia. */
export function ageOn(birthISO: string, refISO: string): number {
  const b = new Date(birthISO + "T00:00:00");
  const r = new Date(refISO.slice(0, 10) + "T00:00:00");
  let age = r.getFullYear() - b.getFullYear();
  const m = r.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && r.getDate() < b.getDate())) age--;
  return age;
}
