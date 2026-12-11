// POST /api/admin/inscripciones/<id> — acciones del panel sobre una inscripción.
// Cuerpo JSON: { action: "marcar_pagada", reference } | { action: "cancelar", reason }
//            | { action: "reactivar" } | { action: "nota", note }
import type { APIRoute } from "astro";
import { categories } from "../../../../data/categories";
import { event } from "../../../../data/event";
import { holdsSpot } from "../../../../lib/registration";
import { sessionUser, unauthorized } from "../../../../server/auth";
import { json } from "../../../../server/http";
import { markPaidManually } from "../../../../server/registrations";
import { getStore } from "../../../../server/store";

export const prerender = false;

export const GET: APIRoute = async ({ cookies, params }) => {
  if (!sessionUser(cookies)) return unauthorized();
  const store = getStore();
  const reg = await store.get(params.id!);
  if (!reg) return json({ error: "No encontrada" }, 404);
  return json({ registration: reg, payments: await store.listPayments(reg.id) });
};

export const POST: APIRoute = async ({ cookies, params, request }) => {
  const user = sessionUser(cookies);
  if (!user) return unauthorized();
  const store = getStore();
  const reg = await store.get(params.id!);
  if (!reg) return json({ error: "No encontrada" }, 404);
  const body = (await request.json().catch(() => ({}))) as Record<string, string>;
  const stamp = `[${new Date().toISOString().slice(0, 16)}] ${user}:`;
  const note = (line: string) => [reg.adminNote, `${stamp} ${line}`].filter(Boolean).join("\n");

  try {
    switch (body.action) {
      case "marcar_pagada": {
        const ref = String(body.reference ?? "").trim().slice(0, 80);
        if (!ref) return json({ error: "Escribe la referencia del comprobante." }, 422);
        if (reg.status === "pagada") return json({ error: "Ya está pagada." }, 409);
        if (!holdsSpot(reg)) {
          // Vencida o cancelada: solo se reactiva si todavía hay cupo.
          const cat = categories.find((c) => c.id === reg.categoryId)!;
          const occ = (await store.occupancy(event.edition))[reg.categoryId] ?? 0;
          if (occ >= cat.capacity && body.force !== "1") return json({ error: `No quedan cupos en ${cat.name}. Confirma para sobrepasar el cupo.`, needsForce: true }, 409);
        }
        return json({ registration: await markPaidManually(reg.id, ref, user) });
      }
      case "cancelar":
        return json({ registration: await store.update(reg.id, { status: "cancelada", adminNote: note(`cancelada. ${String(body.reason ?? "").slice(0, 200)}`) }) });
      case "reembolsar":
        return json({ registration: await store.update(reg.id, { status: "reembolsada", adminNote: note(`reembolsada. ${String(body.reason ?? "").slice(0, 200)}`) }) });
      case "nota":
        return json({ registration: await store.update(reg.id, { adminNote: note(String(body.note ?? "").slice(0, 500)) }) });
      default:
        return json({ error: "Acción desconocida" }, 400);
    }
  } catch (err) {
    console.error("[admin]", err);
    return json({ error: "No se pudo aplicar la acción (¿documento duplicado activo?)." }, 500);
  }
};
