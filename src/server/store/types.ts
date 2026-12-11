// Contrato de almacenamiento. Cualquier base de datos sirve si implementa esto:
// hoy hay Postgres (Supabase, Neon, RDS, local…) y memoria (demo y pruebas).
// Ver docs/backend-inscripciones.md → «Usar otra base de datos».

import type { NormalizedRegistration, Registration, RegistrationStatus } from "../../lib/registration";

export interface NewRegistration extends NormalizedRegistration {
  edition: string;
  codePrefix: string;
  price: number;
  currency: string;
  expiresAt: string;
  waiverHash: string;
  acceptedAt: string;
  ip: string | null;
  userAgent: string | null;
}

export type ReserveResult =
  | { ok: true; registration: Registration }
  | { ok: false; reason: "sin_cupo" | "duplicado" };

export type PaymentStatus = "creado" | "aprobado" | "rechazado" | "reembolsado";

export interface Payment {
  id?: string;
  registrationId: string;
  provider: string;
  /** Identificador del cobro en la pasarela (orden, sesión, transacción). */
  providerRef: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  /** Respuesta de la pasarela, para auditoría. Nunca datos de tarjeta. */
  raw?: unknown;
  createdAt?: string;
  updatedAt?: string;
}

export type RegistrationPatch = Partial<
  Pick<Registration, "status" | "paidAt" | "paymentProvider" | "paymentReference" | "adminNote">
>;

export interface Store {
  readonly kind: "postgres" | "memory";
  /**
   * Reserva un cupo de forma atómica: marca como vencidas las pendientes fuera
   * de plazo, comprueba cupo y documento duplicado, e inserta. Dos personas que
   * se inscriben a la vez por el último cupo no pueden quedarse ambas con él.
   */
  reserve(input: NewRegistration, capacity: number): Promise<ReserveResult>;
  get(id: string): Promise<Registration | null>;
  getByCode(code: string): Promise<Registration | null>;
  list(edition: string): Promise<Registration[]>;
  /** Cupos ocupados (pagadas + pendientes vigentes) por categoría. */
  occupancy(edition: string): Promise<Record<string, number>>;
  update(id: string, patch: RegistrationPatch): Promise<Registration | null>;
  /** Crea o actualiza el pago por (provider, providerRef). */
  savePayment(p: Payment): Promise<Payment>;
  getPayment(provider: string, providerRef: string): Promise<Payment | null>;
  listPayments(registrationId: string): Promise<Payment[]>;
  /**
   * Registra un evento de webhook. Devuelve false si ya se había recibido
   * (las pasarelas reintentan: así cada evento se procesa una sola vez).
   */
  claimWebhookEvent(provider: string, eventId: string, payload: unknown): Promise<boolean>;
}

export type { RegistrationStatus };
