import type { APIContext } from "astro";
import { env } from "./env";

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

export function clientIp(ctx: APIContext): string | null {
  const h = ctx.request.headers;
  const fwd = h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (fwd) return fwd;
  try {
    return ctx.clientAddress ?? null;
  } catch {
    return null;
  }
}

/** Origen público: SITE_URL si existe (detrás de proxies), si no el de la petición. */
export const publicOrigin = (ctx: APIContext) => {
  const site = env("SITE_URL");
  return site ? new URL(site).origin : ctx.url.origin;
};
