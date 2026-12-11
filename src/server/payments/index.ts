import { env, isDemo, isProd } from "../env";
import { manualProvider } from "./manual";
import { mockProvider } from "./mock";
import type { PaymentProvider } from "./types";

// Registro de pasarelas. Para añadir una: crea src/server/payments/<id>.ts que
// implemente PaymentProvider y agrégala aquí. Ver docs/pasarela-de-pago.md.
const providers: Record<string, PaymentProvider> = {
  manual: manualProvider,
  mock: mockProvider,
  // pixelpay: pixelpayProvider,
  // tilopay: tilopayProvider,
};

/** Pasarela activa: PAYMENT_PROVIDER, o `mock` en la demo y `manual` en otro caso. */
export function activeProvider(): PaymentProvider {
  const id = env("PAYMENT_PROVIDER") ?? (isDemo() ? "mock" : "manual");
  const p = providers[id];
  if (!p) throw new Error(`PAYMENT_PROVIDER="${id}" no está registrada en src/server/payments/index.ts`);
  if (id === "mock" && isProd() && !isDemo() && env("ALLOW_MOCK_PAYMENTS") !== "1")
    throw new Error("La pasarela simulada no se puede usar en producción.");
  return p;
}

export const getProvider = (id: string): PaymentProvider | undefined => providers[id];

export type { PaymentProvider };
