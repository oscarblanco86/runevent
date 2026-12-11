// POST /api/pagos/simulado — botones «Aprobar» / «Rechazar» de la pasarela simulada.
// Arma un webhook FIRMADO y lo pasa por el mismo camino que usaría una pasarela real.
import type { APIRoute } from "astro";
import { randomUUID } from "node:crypto";
import { activeProvider } from "../../../server/payments";
import { MOCK_SIGNATURE_HEADER, mockProvider, signMock } from "../../../server/payments/mock";
import { applyPaymentEvent } from "../../../server/registrations";
import { getStore } from "../../../server/store";

export const prerender = false;

export const POST: APIRoute = async ({ request, redirect, url }) => {
  if (activeProvider().id !== "mock") return new Response("La pasarela simulada no está activa", { status: 404 });
  const form = await request.formData();
  const ref = String(form.get("ref") ?? "");
  const approve = form.get("decision") === "aprobar";
  const payment = await getStore().getPayment("mock", ref);
  if (!payment) return new Response("Cobro no encontrado", { status: 404 });

  const body = JSON.stringify({
    eventId: `evt_${randomUUID()}`,
    providerRef: ref,
    registrationId: payment.registrationId,
    status: approve ? "aprobado" : "rechazado",
    amount: payment.amount,
    currency: payment.currency,
    reference: approve ? `AUT-${Math.floor(100000 + Math.random() * 899999)}` : undefined,
  });
  const webhook = new Request(new URL("/api/pagos/webhook/mock", url), {
    method: "POST",
    headers: { "content-type": "application/json", [MOCK_SIGNATURE_HEADER]: signMock(body) },
    body,
  });
  const ev = await mockProvider.parseWebhook(webhook);
  if (ev) await applyPaymentEvent("mock", ev);
  return redirect(`/pago/${payment.registrationId}/?resultado=${approve ? "aprobado" : "rechazado"}`, 303);
};
