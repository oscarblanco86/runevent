// Inscritos FICTICIOS para la demo (sin base de datos). Generados con una
// semilla fija: siempre salen los mismos. Las cantidades activas coinciden con
// `registered` de src/data/categories.ts para que el sitio estático y el panel cuadren.

import { createHash, randomUUID } from "node:crypto";
import { categories } from "../../data/categories";
import { event } from "../../data/event";
import { waiver, waiverText } from "../../data/waiver";
import { ageGroupFor, type Registration, type RegistrationStatus } from "../../lib/registration";
import { ageOn } from "../../lib/calc";

const F = ["María", "Ana", "Sofía", "Daniela", "Gabriela", "Valeria", "Karla", "Andrea", "Lucía", "Fernanda", "Paola", "Carmen", "Alejandra", "Diana"];
const M = ["José", "Carlos", "Luis", "Jorge", "Mario", "Óscar", "Héctor", "Daniel", "Andrés", "Fernando", "Ricardo", "Juan", "Kevin", "David"];
const L = ["López", "Martínez", "Hernández", "Rodríguez", "Mejía", "Flores", "Reyes", "Castillo", "Zelaya", "Matamoros", "Aguilar", "Banegas", "Cruz", "Pineda", "Ordóñez", "Midence"];
const CITIES: [string, number][] = [["Tegucigalpa", 46], ["Valle de Ángeles", 12], ["San Pedro Sula", 10], ["Comayagua", 6], ["Santa Lucía", 6], ["Danlí", 4], ["La Ceiba", 4], ["Choluteca", 3], ["Siguatepeque", 3], ["San Salvador", 2], ["Managua", 2], ["Guatemala", 2]];
const CLUBS: [string | null, number][] = [[null, 55], ["Neblina Runners", 10], ["Capital Runners", 8], ["Pumas Trail", 6], ["Corredores del Picacho", 6], ["Run Club SPS", 5], ["Team Ultra HN", 4], ["Amigos del Asfalto", 3], ["Club de Corredores UNAH", 3]];
const BLOOD: [string | null, number][] = [[null, 35], ["O+", 35], ["A+", 15], ["B+", 7], ["AB+", 2], ["O-", 3], ["A-", 2], ["B-", 1]];
const SIZES_F: [string, number][] = [["XS", 12], ["S", 32], ["M", 32], ["L", 16], ["XL", 6], ["XXL", 2]];
const SIZES_M: [string, number][] = [["XS", 2], ["S", 12], ["M", 32], ["L", 30], ["XL", 16], ["XXL", 8]];
const MEDICAL = ["Asma controlada", "Alergia a la penicilina", "Hipertensión controlada", "Diabetes tipo 1", "Alergia a las abejas", "Operación de rodilla (2024)"];
const REL = ["Madre o padre", "Pareja", "Hermana o hermano", "Amistad", "Otro familiar"];
const FOREIGN: Record<string, string> = { "San Salvador": "El Salvador", Managua: "Nicaragua", Guatemala: "Guatemala" };

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedDemo(store: { _all: Registration[] }, now = new Date()) {
  const r = rng(2027);
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const weighted = <T>(a: [T, number][]) => {
    let x = r() * a.reduce((s, [, w]) => s + w, 0);
    for (const [v, w] of a) if ((x -= w) < 0) return v;
    return a[a.length - 1][0];
  };
  const hash = createHash("sha256").update(waiverText).digest("hex");
  const raceYear = Number(event.startDate.slice(0, 4));
  const dayMs = 86_400_000;
  let seq = 0;

  for (const c of categories) {
    const inactive = Math.round(c.registered * 0.06); // vencidas y canceladas, no ocupan cupo
    for (let i = 0; i < c.registered + inactive; i++) {
      const branch = r() < (c.id === "5k" ? 0.55 : c.id === "10k" ? 0.45 : 0.36) ? "F" : "M";
      // Edades: más jóvenes en 5K, más veteranos en 21K.
      const minAge = Math.max(c.minAge, 12);
      const age = Math.min(72, minAge + Math.floor(Math.pow(r(), 1.4) * (c.id === "21k" ? 45 : 50)) + (c.id === "5k" ? 0 : 6));
      const birth = new Date(Date.UTC(raceYear - age - 1, Math.floor(r() * 12), 1 + Math.floor(r() * 27)));
      const birthDate = birth.toISOString().slice(0, 10);
      const realAge = ageOn(birthDate, event.startDate);
      if (realAge < c.minAge) {
        i--;
        continue;
      }
      // Inscripciones repartidas en 75 días, con picos al abrir y en las últimas semanas.
      const t = r() < 0.25 ? r() * 0.15 : r() < 0.5 ? 0.75 + r() * 0.25 : r();
      const created = new Date(now.getTime() - (1 - t) * 75 * dayMs - r() * dayMs);
      const city = weighted(CITIES);
      const first = branch === "F" ? pick(F) : pick(M);
      const last = `${pick(L)} ${pick(L)}`;
      let status: RegistrationStatus;
      if (i >= c.registered) status = r() < 0.75 ? "vencida" : "cancelada";
      else status = created.getTime() > now.getTime() - 2 * dayMs ? "pendiente" : r() < 0.06 ? "pendiente" : "pagada";
      const expires = status === "pendiente" ? new Date(now.getTime() + (6 + r() * 40) * 3_600_000) : new Date(created.getTime() + 48 * 3_600_000);
      const minor = realAge < 18;
      seq++;
      const iso = created.toISOString();
      const paceMin = c.distanceKm * (4.2 + r() * 4.5);
      store._all.push({
        id: randomUUID(),
        code: `${event.registration.codePrefix}-${String(seq).padStart(5, "0")}`,
        edition: event.edition,
        categoryId: c.id,
        ageGroupId: ageGroupFor(c.ageGroups, realAge)?.id ?? null,
        branch,
        firstName: first,
        lastName: last,
        bibName: first.slice(0, 16),
        docType: FOREIGN[city] ? "pasaporte" : "dni",
        docNumber: FOREIGN[city] ? `P${String(1e7 + seq * 7919).slice(0, 8)}` : `0801${birth.getUTCFullYear()}${String(10000 + seq).slice(-5)}`,
        birthDate,
        nationality: FOREIGN[city] ?? (r() < 0.02 ? "Estados Unidos" : "Honduras"),
        residenceCity: city,
        email: `corredor${seq}@example.com`,
        phone: `9${String(1000000 + Math.floor(r() * 8999999))}`,
        shirtCut: branch === "F" ? (r() < 0.93 ? "dama" : "caballero") : "caballero",
        shirtSize: weighted(branch === "F" ? SIZES_F : SIZES_M),
        club: weighted(CLUBS),
        bloodType: weighted(BLOOD),
        medicalNotes: r() < 0.05 ? pick(MEDICAL) : null,
        emergencyName: `${pick(r() < 0.5 ? F : M)} ${pick(L)}`,
        emergencyRelationship: minor ? "Madre o padre" : pick(REL),
        emergencyPhone: `3${String(1000000 + Math.floor(r() * 8999999))}`,
        guardianName: minor ? `${pick(r() < 0.5 ? F : M)} ${last.split(" ")[0]} ${pick(L)}` : null,
        guardianDoc: minor ? `0801${raceYear - 40}${String(20000 + seq).slice(-5)}` : null,
        guardianPhone: minor ? `9${String(1000000 + Math.floor(r() * 8999999))}` : null,
        estimatedMinutes: r() < 0.7 ? Math.round(paceMin) : null,
        referralSource: r() < 0.8 ? pick(event.registration.referralSources) : null,
        marketingOptIn: r() < 0.6,
        waiverVersion: waiver.version,
        waiverHash: hash,
        waiverAcceptedAt: iso,
        rulesAcceptedAt: iso,
        privacyAcceptedAt: iso,
        ip: null,
        userAgent: "seed",
        price: c.price,
        currency: event.registration.currency,
        status,
        expiresAt: expires.toISOString(),
        paidAt: status === "pagada" ? new Date(created.getTime() + r() * 40 * 3_600_000).toISOString() : null,
        paymentProvider: status === "pagada" ? (r() < 0.55 ? "mock" : "manual") : null,
        paymentReference: status === "pagada" ? `DEMO-${100000 + seq}` : null,
        adminNote: null,
        createdAt: iso,
        updatedAt: iso,
      });
    }
  }
  store._all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
