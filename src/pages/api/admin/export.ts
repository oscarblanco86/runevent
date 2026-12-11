// GET /api/admin/export?tipo=<tipo>&alcance=pagadas|activas — descargas CSV del panel.
// Tipos: inscritos, kits, medallas, premiacion, camisetas, menores, medico, clubes.
import type { APIRoute } from "astro";
import { categories } from "../../../data/categories";
import { event } from "../../../data/event";
import { ageOn } from "../../../lib/calc";
import { effectiveStatus, STATUS_LABEL, type Registration } from "../../../lib/registration";
import { clubs, inScope, medals, medical, minors, shirts, toCsv, type Scope } from "../../../lib/reports";
import { sessionUser, unauthorized } from "../../../server/auth";
import { reportCategories } from "../../../server/report-context";
import { getStore } from "../../../server/store";

export const prerender = false;

const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
const groupLabel = (r: Registration) => categories.find((c) => c.id === r.categoryId)?.ageGroups.find((g) => g.id === r.ageGroupId)?.label ?? "";
const cutLabel = (id: string) => event.registration.shirtCuts.find((c) => c.id === id)?.label ?? id;
const byName = (a: Registration, b: Registration) => a.lastName.localeCompare(b.lastName, "es") || a.firstName.localeCompare(b.firstName, "es");

export const GET: APIRoute = async ({ cookies, url }) => {
  if (!sessionUser(cookies)) return unauthorized();
  const tipo = url.searchParams.get("tipo") ?? "inscritos";
  const scope: Scope = url.searchParams.get("alcance") === "activas" ? "activas" : "pagadas";
  const all = await getStore().list(event.edition);
  const now = new Date();
  const list = all.filter((r) => inScope(r, scope, now)).sort(byName);
  const cats = reportCategories();
  const L = event.logistics;
  let csv: string;

  switch (tipo) {
    case "inscritos":
      // Todas, con cualquier estado: es el respaldo completo (incluye datos de salud).
      csv = toCsv(
        ["Código", "Estado", "Distancia", "Categoría", "Rama", "Apellidos", "Nombres", "Nombre dorsal", "Tipo doc.", "Documento", "Nacimiento", "Edad carrera", "Nacionalidad", "Ciudad", "Correo", "Teléfono", "Corte", "Talla", "Club", "Sangre", "Condiciones médicas", "Emergencia", "Parentesco", "Tel. emergencia", "Tutor", "Doc. tutor", "Tel. tutor", "Tiempo estimado (min)", "Cómo se enteró", "Acepta marketing", "Precio", "Moneda", "Pasarela", "Referencia pago", "Pagada", "Vence", "Exoneración (versión)", "Exoneración aceptada", "Creada", "Notas"],
        [...all].sort(byName).map((r) => [
          r.code, STATUS_LABEL[effectiveStatus(r, now)], catName(r.categoryId), groupLabel(r), r.branch, r.lastName, r.firstName, r.bibName, r.docType, r.docNumber, r.birthDate,
          ageOn(r.birthDate, event.startDate), r.nationality, r.residenceCity, r.email, r.phone, cutLabel(r.shirtCut), r.shirtSize, r.club, r.bloodType, r.medicalNotes,
          r.emergencyName, r.emergencyRelationship, r.emergencyPhone, r.guardianName, r.guardianDoc, r.guardianPhone, r.estimatedMinutes, r.referralSource,
          r.marketingOptIn ? "sí" : "no", r.price, r.currency, r.paymentProvider, r.paymentReference, r.paidAt, r.expiresAt, r.waiverVersion, r.waiverAcceptedAt, r.createdAt, r.adminNote,
        ]),
      );
      break;
    case "kits":
      // Lista para la entrega de kits: ordenada por apellido, con casilla de firma.
      csv = toCsv(
        ["Apellidos", "Nombres", "Documento", "Código", "Distancia", "Categoría", "Rama", "Corte", "Talla", "Menor de edad", "Tutor", "Entregado (firma)"],
        list.map((r) => [r.lastName, r.firstName, r.docNumber, r.code, catName(r.categoryId), groupLabel(r), r.branch, cutLabel(r.shirtCut), r.shirtSize, ageOn(r.birthDate, event.startDate) < 18 ? "sí" : "", r.guardianName, ""]),
      );
      break;
    case "medallas": {
      const m = medals(all, cats, { scope, marginPct: L.medalMarginPct, podiumGeneral: L.podium.general, podiumByAgeGroup: L.podium.byAgeGroup }, now);
      csv = toCsv(
        ["Distancia", "Inscritos", `Medallas finalista (+${L.medalMarginPct} %)`, "Premios general", "Premios por edad", "Premios total", "Premios máximo posible"],
        [...m.rows.map((r) => [r.name, r.registered, r.finisher, r.podiumGeneral, r.podiumByGroup, r.podiumTotal, r.podiumMax]), ["TOTAL", m.totals.registered, m.totals.finisher, "", "", m.totals.podium, m.totals.podiumMax]],
      );
      break;
    }
    case "premiacion": {
      const m = medals(all, cats, { scope, marginPct: L.medalMarginPct, podiumGeneral: L.podium.general, podiumByAgeGroup: L.podium.byAgeGroup }, now);
      csv = toCsv(["Distancia", "Categoría", "Rama", "Inscritos", "Premios"], m.rows.flatMap((r) => r.groups.map((g) => [r.name, g.label, g.branch, g.registered, g.awards])));
      break;
    }
    case "camisetas": {
      const rows: (string | number)[][] = [];
      for (const c of [undefined, ...categories.map((c) => c.id)]) {
        const s = shirts(all, event.registration.shirtSizes, event.registration.shirtCuts, { scope, marginPct: L.shirtMarginPct, categoryId: c }, now);
        for (const r of s.rows) rows.push([c ? catName(c) : "TODAS", r.label, ...r.counts, r.total, ...r.withMargin, r.withMargin.reduce((a, b) => a + b, 0)]);
      }
      const sz = event.registration.shirtSizes;
      csv = toCsv(["Distancia", "Corte", ...sz, "Total", ...sz.map((s) => `${s} +${L.shirtMarginPct}%`), "Total con margen"], rows);
      break;
    }
    case "menores":
      csv = toCsv(
        ["Apellidos", "Nombres", "Edad", "Distancia", "Tutor", "Doc. tutor", "Tel. tutor", "Código"],
        minors(all, event.startDate, scope, now).map((r) => [r.lastName, r.firstName, r.age, catName(r.categoryId), r.guardianName, r.guardianDoc, r.guardianPhone, r.code]),
      );
      break;
    case "medico": {
      // Lista para el equipo médico: solo quien declaró condiciones. Dato sensible.
      const m = medical(all, scope, now);
      csv = toCsv(
        ["Apellidos", "Nombres", "Distancia", "Edad", "Sangre", "Condiciones", "Emergencia", "Parentesco", "Tel. emergencia", "Código"],
        m.withNotes.map((r) => [r.lastName, r.firstName, catName(r.categoryId), ageOn(r.birthDate, event.startDate), r.bloodType, r.medicalNotes, r.emergencyName, r.emergencyRelationship, r.emergencyPhone, r.code]),
      );
      break;
    }
    case "clubes":
      csv = toCsv(["Club", "Inscritos"], clubs(all, scope, now).clubs.map((c) => [c.label, c.count]));
      break;
    default:
      return new Response("Tipo de reporte desconocido", { status: 400 });
  }

  const file = `${event.registration.codePrefix.toLowerCase()}-${tipo}-${scope}-${now.toISOString().slice(0, 10)}.csv`;
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file}"`, "cache-control": "no-store" },
  });
};
