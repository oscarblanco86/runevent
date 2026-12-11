// POST /api/inscripciones — crea una inscripción pendiente de pago.
// Respuesta 201: { id, code, status, total, expiresAt, next }
//   next = { type: "redirect", url } → ir a la pasarela
//   next = { type: "manual", url }   → página con instrucciones de pago
import type { APIRoute } from "astro";
import { emptyInput, type RegistrationInput } from "../../lib/registration";
import { createRegistration } from "../../server/registrations";
import { clientIp, json, publicOrigin } from "../../server/http";

export const prerender = false;

export const POST: APIRoute = async (ctx) => {
  let body: Partial<RegistrationInput>;
  try {
    body = await ctx.request.json();
  } catch {
    return json({ error: "Cuerpo JSON inválido" }, 400);
  }
  // Solo se aceptan las claves conocidas, con su tipo.
  const base = emptyInput();
  const input = Object.fromEntries(
    Object.entries(base).map(([k, def]) => {
      const v = (body as Record<string, unknown>)[k];
      return [k, typeof def === "boolean" ? v === true : typeof v === "string" ? v : def];
    }),
  ) as unknown as RegistrationInput;

  try {
    const origin = publicOrigin(ctx);
    const res = await createRegistration(input, { ip: clientIp(ctx), userAgent: ctx.request.headers.get("user-agent"), origin });
    if (!res.ok) return json({ error: res.error, fields: res.fields }, res.status);
    const r = res.registration;
    const statusUrl = new URL(`/pago/${r.id}/`, origin).toString();
    return json(
      {
        id: r.id,
        code: r.code,
        status: r.status,
        total: r.price,
        currency: r.currency,
        expiresAt: r.expiresAt,
        next: res.checkout.type === "redirect" ? { type: "redirect", url: res.checkout.url } : { type: "manual", url: statusUrl },
      },
      201,
    );
  } catch (err) {
    console.error("[inscripciones]", err);
    return json({ error: "No pudimos guardar tu inscripción. Inténtalo de nuevo en unos minutos." }, 500);
  }
};
