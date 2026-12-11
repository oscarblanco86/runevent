// POST /api/pagos/checkout — vuelve a abrir la pasarela para una inscripción pendiente
// (botón «Pagar ahora» de /pago/<id>/, p. ej. después de un pago rechazado).
import type { APIRoute } from "astro";
import { effectiveStatus } from "../../../lib/registration";
import { startCheckout } from "../../../server/registrations";
import { getStore } from "../../../server/store";
import { publicOrigin } from "../../../server/http";

export const prerender = false;

export const POST: APIRoute = async (ctx) => {
  const id = String((await ctx.request.formData()).get("id") ?? "");
  const reg = await getStore().get(id);
  if (!reg) return new Response("Inscripción no encontrada", { status: 404 });
  if (effectiveStatus(reg) !== "pendiente") return ctx.redirect(`/pago/${reg.id}/`, 303);
  const checkout = await startCheckout(reg, publicOrigin(ctx));
  return ctx.redirect(checkout.type === "redirect" ? checkout.url : `/pago/${reg.id}/`, 303);
};
