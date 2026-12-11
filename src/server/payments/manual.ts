// Pago manual: transferencia o depósito bancario (event.registration.payment).
// No hay webhook: la organización concilia el comprobante y marca la
// inscripción como pagada desde el panel (/admin/).

import type { PaymentProvider } from "./types";

export const manualProvider: PaymentProvider = {
  id: "manual",
  label: "Transferencia o depósito",
  async createCheckout() {
    return { type: "manual" };
  },
  async parseWebhook() {
    return null;
  },
};
