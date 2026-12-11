// Almacenamiento en memoria: para la demo, el desarrollo local y las pruebas.
// Los datos se pierden al reiniciar el servidor y NO se comparten entre las
// instancias de una función serverless: en producción usa DATABASE_URL.

import { randomUUID } from "node:crypto";
import { effectiveStatus, holdsSpot, type Registration } from "../../lib/registration";
import type { NewRegistration, Payment, RegistrationPatch, ReserveResult, Store } from "./types";

export function createMemoryStore(): Store & { _all: Registration[] } {
  const regs: Registration[] = [];
  const payments: Payment[] = [];
  const events = new Set<string>();
  let seq = 0;

  const expire = (edition: string) => {
    const now = new Date();
    for (const r of regs)
      if (r.edition === edition && r.status === "pendiente" && effectiveStatus(r, now) === "vencida") {
        r.status = "vencida";
        r.updatedAt = now.toISOString();
      }
  };

  return {
    kind: "memory",
    _all: regs,

    async reserve(input: NewRegistration, capacity: number): Promise<ReserveResult> {
      // JavaScript es de un solo hilo: esta función no se intercala con otra
      // entre la comprobación y la inserción, así que no necesita bloqueo.
      expire(input.edition);
      const active = regs.filter((r) => r.edition === input.edition && holdsSpot(r));
      if (active.some((r) => r.docType === input.docType && r.docNumber === input.docNumber)) return { ok: false, reason: "duplicado" };
      if (active.filter((r) => r.categoryId === input.categoryId).length >= capacity) return { ok: false, reason: "sin_cupo" };
      const { codePrefix, acceptedAt, ...rest } = input;
      seq = Math.max(seq, regs.length) + 1; // los datos de demo ya usan códigos
      const now = new Date().toISOString();
      const reg: Registration = {
        ...rest,
        id: randomUUID(),
        code: `${codePrefix}-${String(seq).padStart(5, "0")}`,
        status: "pendiente",
        paidAt: null,
        paymentProvider: null,
        paymentReference: null,
        waiverAcceptedAt: acceptedAt,
        rulesAcceptedAt: acceptedAt,
        privacyAcceptedAt: acceptedAt,
        adminNote: null,
        createdAt: acceptedAt,
        updatedAt: now,
      };
      regs.push(reg);
      return { ok: true, registration: { ...reg } };
    },

    async get(id) {
      const r = regs.find((x) => x.id === id);
      return r ? { ...r } : null;
    },
    async getByCode(code) {
      const r = regs.find((x) => x.code === code.toUpperCase());
      return r ? { ...r } : null;
    },
    async list(edition) {
      expire(edition);
      return regs.filter((r) => r.edition === edition).map((r) => ({ ...r }));
    },
    async occupancy(edition) {
      const out: Record<string, number> = {};
      for (const r of regs) if (r.edition === edition && holdsSpot(r)) out[r.categoryId] = (out[r.categoryId] ?? 0) + 1;
      return out;
    },
    async update(id, patch: RegistrationPatch) {
      const r = regs.find((x) => x.id === id);
      if (!r) return null;
      Object.assign(r, patch, { updatedAt: new Date().toISOString() });
      return { ...r };
    },
    async savePayment(p) {
      const now = new Date().toISOString();
      const existing = payments.find((x) => x.provider === p.provider && x.providerRef === p.providerRef);
      if (existing) {
        Object.assign(existing, p, { id: existing.id, createdAt: existing.createdAt, updatedAt: now });
        return { ...existing };
      }
      const row = { ...p, id: randomUUID(), createdAt: now, updatedAt: now };
      payments.push(row);
      return { ...row };
    },
    async getPayment(provider, providerRef) {
      const p = payments.find((x) => x.provider === provider && x.providerRef === providerRef);
      return p ? { ...p } : null;
    },
    async listPayments(registrationId) {
      return payments.filter((p) => p.registrationId === registrationId).map((p) => ({ ...p }));
    },
    async claimWebhookEvent(provider, eventId) {
      const key = `${provider}:${eventId}`;
      if (events.has(key)) return false;
      events.add(key);
      return true;
    },
  };
}
