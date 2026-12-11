// POST /api/pagos/webhook/<provider> — confirmaciones de la pasarela.
// Esta es la URL que se registra en el panel de la pasarela (ver docs/pasarela-de-pago.md).
// Responde 200 también a eventos repetidos o ignorados: si respondes error, la pasarela reintenta.
import type { APIRoute } from "astro";
import { getProvider } from "../../../../server/payments";
import { applyPaymentEvent } from "../../../../server/registrations";
import { json } from "../../../../server/http";

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const provider = getProvider(params.provider ?? "");
  if (!provider) return json({ error: "Pasarela desconocida" }, 404);
  const ev = await provider.parseWebhook(request);
  if (!ev) return json({ error: "Firma inválida" }, 401);
  try {
    const res = await applyPaymentEvent(provider.id, ev);
    if (!res.ok) return json({ error: res.error }, res.status);
    console.info(`[webhook ${provider.id}] ${ev.eventId} ${ev.status} → ${res.outcome}${res.note ? ` (${res.note})` : ""}`);
    return json({ received: true, outcome: res.outcome });
  } catch (err) {
    console.error(`[webhook ${provider.id}]`, err);
    // 500: la pasarela reintentará más tarde.
    return json({ error: "Error interno" }, 500);
  }
};
