// Pasarela SIMULADA para desarrollo y demo. Se comporta como una pasarela
// alojada real: redirige a una página de pago (/pago/simulado/), y la
// confirmación llega por un webhook firmado con HMAC-SHA256. Sirve de
// plantilla para implementar una pasarela de verdad.
//
// Nunca la actives en producción con dinero real: cualquiera puede «aprobar».

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "../env";
import type { PaymentEvent, PaymentProvider } from "./types";

export const MOCK_SIGNATURE_HEADER = "x-mock-signature";

export const mockSecret = () => env("PAYMENT_WEBHOOK_SECRET") ?? "runevent-mock-secret";

export const signMock = (body: string, secret = mockSecret()) => createHmac("sha256", secret).update(body).digest("hex");

export const mockProvider: PaymentProvider = {
  id: "mock",
  label: "Tarjeta (pasarela simulada)",

  async createCheckout(reg, ctx) {
    // Una pasarela real devolvería aquí la URL de su página de pago.
    const providerRef = `mock_${randomUUID()}`;
    const url = new URL("/pago/simulado/", ctx.origin);
    url.searchParams.set("ref", providerRef);
    url.searchParams.set("reg", reg.id);
    return { type: "redirect", url: url.toString(), providerRef, raw: { amount: reg.price, currency: reg.currency } };
  },

  async parseWebhook(request) {
    const body = await request.text();
    const given = request.headers.get(MOCK_SIGNATURE_HEADER) ?? "";
    const expected = signMock(body);
    // Comparación en tiempo constante: no filtra la firma por tiempos de respuesta.
    if (given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null;
    const data = JSON.parse(body) as Partial<PaymentEvent>;
    if (!data.eventId || !data.providerRef || !data.registrationId || !data.status) return null;
    return {
      eventId: data.eventId,
      providerRef: data.providerRef,
      registrationId: data.registrationId,
      status: data.status,
      amount: Number(data.amount),
      currency: String(data.currency),
      reference: data.reference,
      raw: data,
    };
  },
};
