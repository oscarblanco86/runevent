// Contrato de una pasarela de pago. Para conectar una nueva (PixelPay, Tilopay,
// PayPal, Stripe, BAC Compra Click…) implementa esta interfaz y regístrala en
// src/server/payments/index.ts. Guía completa: docs/pasarela-de-pago.md

import type { Registration } from "../../lib/registration";

export interface CheckoutContext {
  /** Origen público del sitio (https://mi-carrera.com) para armar URLs de retorno y webhook. */
  origin: string;
  /** Página a la que vuelve el corredor al terminar o cancelar: /pago/<id>/ */
  returnUrl: string;
  /** URL que la pasarela debe llamar al confirmar el pago: /api/pagos/webhook/<provider> */
  webhookUrl: string;
}

export type CheckoutResult =
  /** Pasarela alojada: el corredor paga en el sitio de la pasarela y vuelve a returnUrl. */
  | { type: "redirect"; url: string; providerRef: string; raw?: unknown }
  /** Sin cobro en línea: se muestran las instrucciones de transferencia o depósito. */
  | { type: "manual" };

/** Evento ya verificado (firma válida) y traducido al modelo de RunEvent. */
export interface PaymentEvent {
  /** Id único del evento en la pasarela: evita procesar dos veces un reintento. */
  eventId: string;
  providerRef: string;
  /** Id de la inscripción que se envió a la pasarela (metadata / order_id). */
  registrationId: string;
  status: "aprobado" | "rechazado" | "reembolsado";
  amount: number;
  currency: string;
  /** Referencia visible para conciliación (n.º de autorización o transacción). */
  reference?: string;
  raw?: unknown;
}

export interface PaymentProvider {
  /** Identificador corto; también es el segmento de la URL del webhook. */
  readonly id: string;
  /** Nombre para mostrar al corredor. */
  readonly label: string;
  createCheckout(reg: Registration, ctx: CheckoutContext): Promise<CheckoutResult>;
  /**
   * Lee y VERIFICA el webhook (firma HMAC, token o consulta a la API de la
   * pasarela). Devuelve null si la firma no es válida o el evento no interesa.
   * Nunca confíes en datos del navegador para marcar un pago como aprobado.
   */
  parseWebhook(request: Request): Promise<PaymentEvent | null>;
}
