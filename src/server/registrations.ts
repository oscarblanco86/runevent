// Reglas de negocio de la inscripción y del pago. Las rutas /api solo traducen
// HTTP ⇄ estas funciones, así que se pueden probar sin servidor.

import { createHash } from "node:crypto";
import { categories } from "../data/categories";
import { event } from "../data/event";
import { waiver, waiverText } from "../data/waiver";
import { normalize, type FieldErrors, type Registration, type RegistrationInput, type ValidationContext } from "../lib/registration";
import { activeProvider, getProvider } from "./payments";
import type { CheckoutResult, PaymentEvent } from "./payments/types";
import { getStore } from "./store";

export const waiverHash = createHash("sha256").update(waiverText).digest("hex");

export const validationContext = (): ValidationContext => ({
  categories: categories.map((c) => ({ id: c.id, name: c.name, price: c.price, minAge: c.minAge, ageGroups: c.ageGroups })),
  raceDate: event.startDate,
  shirtSizes: event.registration.shirtSizes,
  shirtCuts: event.registration.shirtCuts,
  waiverVersion: waiver.version,
});

export const registrationOpen = (now = new Date()) => event.registration.open && new Date(event.registration.closesAt) > now;

export type CreateResult =
  | { ok: true; registration: Registration; checkout: CheckoutResult }
  | { ok: false; status: number; error: string; fields?: FieldErrors };

export async function createRegistration(
  input: RegistrationInput,
  meta: { ip: string | null; userAgent: string | null; origin: string },
): Promise<CreateResult> {
  if (!registrationOpen()) return { ok: false, status: 409, error: "Las inscripciones están cerradas." };
  // Campo trampa lleno: respondemos como si fuera un error genérico, sin dar pistas.
  if (input.website) return { ok: false, status: 400, error: "No pudimos procesar la inscripción." };

  const parsed = normalize(input, validationContext());
  if (!parsed.ok) return { ok: false, status: 422, error: "Revisa los campos marcados.", fields: parsed.errors };

  const cat = categories.find((c) => c.id === parsed.value.categoryId)!;
  const now = new Date();
  const store = getStore();
  const res = await store.reserve(
    {
      ...parsed.value,
      edition: event.edition,
      codePrefix: event.registration.codePrefix,
      price: parsed.price, // el precio sale del servidor, nunca del formulario
      currency: event.registration.currency,
      expiresAt: new Date(now.getTime() + event.registration.payment.deadlineHours * 3_600_000).toISOString(),
      waiverHash,
      acceptedAt: now.toISOString(),
      ip: meta.ip,
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
    },
    cat.capacity,
  );
  if (!res.ok)
    return res.reason === "sin_cupo"
      ? { ok: false, status: 409, error: `Se agotaron los cupos de ${cat.name}.`, fields: { categoryId: "Esta distancia ya no tiene cupos." } }
      : {
          ok: false,
          status: 409,
          error: "Ya existe una inscripción activa con ese documento. Si no la hiciste tú o necesitas cambiarla, escríbenos.",
          fields: { docNumber: "Este documento ya está inscrito." },
        };

  const checkout = await startCheckout(res.registration, meta.origin);
  return { ok: true, registration: res.registration, checkout };
}

/** Crea el cobro en la pasarela activa y guarda el intento. */
export async function startCheckout(reg: Registration, origin: string): Promise<CheckoutResult> {
  const provider = activeProvider();
  const checkout = await provider.createCheckout(reg, {
    origin,
    returnUrl: new URL(`/pago/${reg.id}/`, origin).toString(),
    webhookUrl: new URL(`/api/pagos/webhook/${provider.id}`, origin).toString(),
  });
  if (checkout.type === "redirect")
    await getStore().savePayment({
      registrationId: reg.id,
      provider: provider.id,
      providerRef: checkout.providerRef,
      amount: reg.price,
      currency: reg.currency,
      status: "creado",
      raw: checkout.raw,
    });
  return checkout;
}

export type ApplyResult = { ok: true; outcome: "aplicado" | "repetido" | "ignorado"; note?: string } | { ok: false; status: number; error: string };

/**
 * Aplica un evento de pago verificado. Idempotente: el mismo evento dos veces
 * no cambia nada la segunda vez.
 */
export async function applyPaymentEvent(providerId: string, ev: PaymentEvent): Promise<ApplyResult> {
  const store = getStore();
  if (!(await store.claimWebhookEvent(providerId, ev.eventId, ev.raw ?? ev))) return { ok: true, outcome: "repetido" };

  const reg = await store.get(ev.registrationId);
  if (!reg) return { ok: false, status: 404, error: "Inscripción no encontrada" };
  const payment = await store.getPayment(providerId, ev.providerRef);
  if (payment && payment.registrationId !== reg.id) return { ok: false, status: 400, error: "El pago no corresponde a la inscripción" };

  await store.savePayment({
    registrationId: reg.id,
    provider: providerId,
    providerRef: ev.providerRef,
    amount: ev.amount,
    currency: ev.currency,
    status: ev.status,
    raw: ev.raw,
  });

  if (ev.status === "rechazado") return { ok: true, outcome: "ignorado", note: "Pago rechazado: la inscripción sigue pendiente." };

  if (ev.status === "reembolsado") {
    await store.update(reg.id, { status: "reembolsada", adminNote: appendNote(reg.adminNote, `Reembolso ${providerId} ${ev.reference ?? ev.providerRef}`) });
    return { ok: true, outcome: "aplicado" };
  }

  // Aprobado: comprobar monto y moneda antes de confirmar el cupo.
  if (Math.abs(ev.amount - reg.price) > 0.009 || ev.currency.toUpperCase() !== reg.currency.toUpperCase()) {
    await store.update(reg.id, {
      adminNote: appendNote(reg.adminNote, `Pago con monto distinto: ${ev.currency} ${ev.amount} (esperado ${reg.currency} ${reg.price}). Revisar.`),
    });
    return { ok: true, outcome: "ignorado", note: "Monto distinto al precio: queda para revisión manual." };
  }
  if (reg.status === "pagada") return { ok: true, outcome: "repetido" };

  const late = reg.status !== "pendiente";
  try {
    await store.update(reg.id, {
      status: "pagada",
      paidAt: new Date().toISOString(),
      paymentProvider: providerId,
      paymentReference: ev.reference ?? ev.providerRef,
      adminNote: late ? appendNote(reg.adminNote, `Pago recibido con la inscripción en estado «${reg.status}». Revisar cupo.`) : reg.adminNote,
    });
  } catch {
    // Postgres: el documento ya tiene otra inscripción activa (se reinscribió tras vencer).
    await store.update(reg.id, { adminNote: appendNote(reg.adminNote, "Pago recibido pero el documento ya tiene otra inscripción activa. Reembolsar o fusionar.") });
    return { ok: true, outcome: "ignorado", note: "Conflicto con otra inscripción activa." };
  }
  return { ok: true, outcome: "aplicado" };
}

/** Pago manual (transferencia o depósito) confirmado desde el panel. */
export async function markPaidManually(id: string, reference: string, actor: string) {
  const store = getStore();
  const reg = await store.get(id);
  if (!reg) return null;
  await store.savePayment({
    registrationId: reg.id,
    provider: "manual",
    providerRef: `manual:${reg.id}:${reference}`,
    amount: reg.price,
    currency: reg.currency,
    status: "aprobado",
    raw: { reference, actor, at: new Date().toISOString() },
  });
  return store.update(id, {
    status: "pagada",
    paidAt: new Date().toISOString(),
    paymentProvider: "manual",
    paymentReference: reference,
    adminNote: appendNote(reg.adminNote, `Pago manual confirmado por ${actor}`),
  });
}

export const resolveProvider = getProvider;

const appendNote = (prev: string | null, line: string) => [prev, `[${new Date().toISOString().slice(0, 16)}] ${line}`].filter(Boolean).join("\n");
