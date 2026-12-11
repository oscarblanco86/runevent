// Reportes del panel. Funciones puras sobre la lista de inscripciones: las usa
// el panel (Vue, en el navegador) y la exportación CSV (servidor).

import { ageOn } from "./calc";
import { effectiveStatus, holdsSpot, type Registration, type RegistrationStatus } from "./registration";
import type { AgeGroup, Branch } from "../data/types";

export interface ReportCategory {
  id: string;
  name: string;
  capacity: number;
  price: number;
  distanceKm: number;
  ageGroups: AgeGroup[];
}

/**
 * Qué inscripciones cuentan para logística:
 * - "pagadas": solo cupos firmes (para pedir al proveedor sin riesgo).
 * - "activas": pagadas + pendientes en plazo (para proyectar).
 */
export type Scope = "pagadas" | "activas";

export const inScope = (r: Registration, scope: Scope, now = new Date()) =>
  scope === "pagadas" ? effectiveStatus(r, now) === "pagada" : holdsSpot(r, now);

const withMargin = (n: number, pct: number) => Math.ceil(n * (1 + pct / 100));

// ─── Resumen y cupos ────────────────────────────────────────────────────────

export function summary(regs: Registration[], cats: ReportCategory[], now = new Date()) {
  const by = (s: RegistrationStatus) => regs.filter((r) => effectiveStatus(r, now) === s);
  const paid = by("pagada");
  const pending = by("pendiente");
  const capacity = cats.reduce((s, c) => s + c.capacity, 0);
  return {
    total: regs.length,
    paid: paid.length,
    pending: pending.length,
    expired: by("vencida").length,
    cancelled: by("cancelada").length + by("reembolsada").length,
    capacity,
    occupied: paid.length + pending.length,
    revenuePaid: paid.reduce((s, r) => s + r.price, 0),
    revenuePending: pending.reduce((s, r) => s + r.price, 0),
    categories: cats.map((c) => {
      const p = paid.filter((r) => r.categoryId === c.id).length;
      const q = pending.filter((r) => r.categoryId === c.id).length;
      return {
        id: c.id,
        name: c.name,
        capacity: c.capacity,
        paid: p,
        pending: q,
        available: Math.max(0, c.capacity - p - q),
        pct: c.capacity ? (p + q) / c.capacity : 0,
        revenuePaid: p * c.price,
      };
    }),
  };
}

// ─── Medallas y premiación ──────────────────────────────────────────────────

export interface MedalOptions {
  scope: Scope;
  /** % extra de medallas de finalista. */
  marginPct: number;
  /** Lugares premiados en la general de cada rama. */
  podiumGeneral: number;
  /** Lugares premiados por categoría de edad y rama. */
  podiumByAgeGroup: number;
}

/**
 * Medallas de finalista = inscritos (+ margen). Premiación: para cada rama, los
 * primeros `podiumGeneral` de la general y `podiumByAgeGroup` por categoría de
 * edad, sin pasar del número de inscritos en cada grupo (si en Leyendas F hay
 * 2 inscritas, se necesitan 2 premios, no 3). Se cuenta como si un corredor
 * premiado en la general también recibiera su premio por edad (caso más alto).
 */
export function medals(regs: Registration[], cats: ReportCategory[], o: MedalOptions, now = new Date()) {
  const rows = cats.map((c) => {
    const list = regs.filter((r) => r.categoryId === c.id && inScope(r, o.scope, now));
    const branches: Branch[] = ["F", "M"];
    const general = branches.reduce((s, b) => s + Math.min(o.podiumGeneral, list.filter((r) => r.branch === b).length), 0);
    const groups = c.ageGroups.flatMap((g) =>
      branches.map((b) => {
        const n = list.filter((r) => r.ageGroupId === g.id && r.branch === b).length;
        return { group: g.id, label: g.label, branch: b, registered: n, awards: Math.min(o.podiumByAgeGroup, n) };
      }),
    );
    const byGroup = groups.reduce((s, g) => s + g.awards, 0);
    const maxPodium = 2 * o.podiumGeneral + c.ageGroups.length * 2 * o.podiumByAgeGroup;
    return {
      id: c.id,
      name: c.name,
      registered: list.length,
      finisher: withMargin(list.length, o.marginPct),
      podiumGeneral: general,
      podiumByGroup: byGroup,
      podiumTotal: general + byGroup,
      podiumMax: maxPodium,
      groups,
    };
  });
  return {
    rows,
    totals: {
      registered: rows.reduce((s, r) => s + r.registered, 0),
      finisher: rows.reduce((s, r) => s + r.finisher, 0),
      podium: rows.reduce((s, r) => s + r.podiumTotal, 0),
      podiumMax: rows.reduce((s, r) => s + r.podiumMax, 0),
    },
  };
}

// ─── Camisetas ──────────────────────────────────────────────────────────────

/** Matriz corte × talla (con margen), en total y por distancia. */
export function shirts(
  regs: Registration[],
  sizes: string[],
  cuts: { id: string; label: string }[],
  o: { scope: Scope; marginPct: number; categoryId?: string },
  now = new Date(),
) {
  const list = regs.filter((r) => inScope(r, o.scope, now) && (!o.categoryId || r.categoryId === o.categoryId));
  const rows = cuts.map((cut) => {
    const counts = sizes.map((s) => list.filter((r) => r.shirtCut === cut.id && r.shirtSize === s).length);
    return {
      cut: cut.id,
      label: cut.label,
      counts,
      withMargin: counts.map((n) => withMargin(n, o.marginPct)),
      total: counts.reduce((a, b) => a + b, 0),
    };
  });
  const colTotals = sizes.map((_, i) => rows.reduce((s, r) => s + r.counts[i], 0));
  return {
    sizes,
    rows,
    colTotals,
    total: list.length,
    totalWithMargin: rows.reduce((s, r) => s + r.withMargin.reduce((a, b) => a + b, 0), 0),
  };
}

// ─── Demografía ─────────────────────────────────────────────────────────────

/** Inscritos por categoría de edad y rama, para cada distancia. */
export function ageBranch(regs: Registration[], cats: ReportCategory[], scope: Scope, now = new Date()) {
  return cats.map((c) => {
    const list = regs.filter((r) => r.categoryId === c.id && inScope(r, scope, now));
    return {
      id: c.id,
      name: c.name,
      groups: c.ageGroups.map((g) => ({
        id: g.id,
        label: g.label,
        F: list.filter((r) => r.ageGroupId === g.id && r.branch === "F").length,
        M: list.filter((r) => r.ageGroupId === g.id && r.branch === "M").length,
      })),
      F: list.filter((r) => r.branch === "F").length,
      M: list.filter((r) => r.branch === "M").length,
    };
  });
}

/** Conteo por una clave de texto, ignorando mayúsculas, tildes y espacios. Ordenado de mayor a menor. */
export function countBy(regs: Registration[], key: (r: Registration) => string | null | undefined, limit = Infinity) {
  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
  const map = new Map<string, { label: string; count: number }>();
  for (const r of regs) {
    const raw = key(r)?.trim();
    if (!raw) continue;
    const k = fold(raw);
    const e = map.get(k);
    if (e) e.count++;
    else map.set(k, { label: raw, count: 1 });
  }
  const sorted = [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"));
  if (sorted.length <= limit) return sorted;
  const rest = sorted.slice(limit).reduce((s, x) => s + x.count, 0);
  return [...sorted.slice(0, limit), { label: "Otros", count: rest }];
}

export const origin = (regs: Registration[], scope: Scope, now = new Date()) => {
  const list = regs.filter((r) => inScope(r, scope, now));
  return {
    nationality: countBy(list, (r) => r.nationality),
    city: countBy(list, (r) => r.residenceCity, 12),
    foreign: list.filter((r) => r.nationality.toLowerCase() !== "honduras").length,
  };
};

export const clubs = (regs: Registration[], scope: Scope, now = new Date()) => {
  const list = regs.filter((r) => inScope(r, scope, now));
  return { clubs: countBy(list, (r) => r.club), withoutClub: list.filter((r) => !r.club).length };
};

export const referral = (regs: Registration[], scope: Scope, now = new Date()) =>
  countBy(
    regs.filter((r) => inScope(r, scope, now)),
    (r) => r.referralSource ?? "Sin respuesta",
  );

// ─── Ritmo de inscripción ───────────────────────────────────────────────────

/** Inscripciones nuevas por día (zona horaria del evento) y acumulado. */
export function daily(regs: Registration[], timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const map = new Map<string, number>();
  for (const r of regs) {
    const d = fmt.format(new Date(r.createdAt));
    map.set(d, (map.get(d) ?? 0) + 1);
  }
  const days = [...map.keys()].sort();
  if (!days.length) return [];
  // Rellena los días sin inscripciones para que la serie sea continua.
  const out: { date: string; count: number; cumulative: number }[] = [];
  let cum = 0;
  for (let d = new Date(days[0] + "T12:00:00Z"); d <= new Date(days[days.length - 1] + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10);
    const n = map.get(k) ?? 0;
    cum += n;
    out.push({ date: k, count: n, cumulative: cum });
  }
  return out;
}

// ─── Seguridad y salud ──────────────────────────────────────────────────────

/** Menores de 18 el día de la carrera: para revisar autorizaciones firmadas en la entrega de kits. */
export const minors = (regs: Registration[], raceDate: string, scope: Scope, now = new Date()) =>
  regs
    .filter((r) => inScope(r, scope, now) && ageOn(r.birthDate, raceDate) < 18)
    .map((r) => ({ ...r, age: ageOn(r.birthDate, raceDate) }))
    .sort((a, b) => a.lastName.localeCompare(b.lastName, "es"));

/** Para el equipo médico: inscritos con condiciones declaradas, y tipos de sangre. */
export function medical(regs: Registration[], scope: Scope, now = new Date()) {
  const list = regs.filter((r) => inScope(r, scope, now));
  return {
    withNotes: list.filter((r) => r.medicalNotes).sort((a, b) => a.lastName.localeCompare(b.lastName, "es")),
    bloodTypes: countBy(list, (r) => r.bloodType ?? "No indicado"),
  };
}

// ─── Oleadas de salida ──────────────────────────────────────────────────────

/** Ritmo estimado (min/km) por tramos, para ordenar corrales de salida. */
export function waves(regs: Registration[], cats: ReportCategory[], scope: Scope, now = new Date()) {
  const bands = [
    { label: "< 5:00 min/km", max: 5 },
    { label: "5:00–6:00", max: 6 },
    { label: "6:00–7:00", max: 7 },
    { label: "7:00–8:30", max: 8.5 },
    { label: "> 8:30", max: Infinity },
  ];
  return cats.map((c) => {
    const list = regs.filter((r) => r.categoryId === c.id && inScope(r, scope, now));
    const paces = list.filter((r) => r.estimatedMinutes).map((r) => r.estimatedMinutes! / c.distanceKm);
    let prev = 0;
    return {
      id: c.id,
      name: c.name,
      noEstimate: list.length - paces.length,
      bands: bands.map((b) => {
        const n = paces.filter((p) => p >= prev && p < b.max).length;
        prev = b.max;
        return { label: b.label, count: n };
      }),
    };
  });
}

// ─── CSV ────────────────────────────────────────────────────────────────────

/** CSV con BOM (Excel abre bien las tildes) y comillas solo donde hace falta. */
export function toCsv(header: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    // Evita inyección de fórmulas al abrir en Excel o Sheets.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
