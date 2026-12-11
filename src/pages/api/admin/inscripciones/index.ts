// GET /api/admin/inscripciones — todas las inscripciones de la edición (solo panel).
import type { APIRoute } from "astro";
import { event } from "../../../../data/event";
import { sessionUser, unauthorized } from "../../../../server/auth";
import { json } from "../../../../server/http";
import { getStore } from "../../../../server/store";

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  if (!sessionUser(cookies)) return unauthorized();
  const store = getStore();
  return json({ registrations: await store.list(event.edition), store: store.kind, now: new Date().toISOString() });
};
