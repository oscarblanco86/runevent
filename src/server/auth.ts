// Acceso al panel: una contraseña (ADMIN_PASSWORD) y una cookie de sesión
// firmada con HMAC (ADMIN_SESSION_SECRET). Suficiente para un equipo pequeño;
// para usuarios con roles, usa Supabase Auth u otro proveedor (ver docs).

import { createHmac, timingSafeEqual } from "node:crypto";
import type { AstroCookies } from "astro";
import { env, isDemo } from "./env";

export const COOKIE = "rv_admin";
const SESSION_HOURS = 12;

/** Contraseña configurada; en la demo sin variable, «demo». null = panel desactivado. */
export const adminPassword = () => env("ADMIN_PASSWORD") ?? (isDemo() ? "demo" : null);

const secret = () => env("ADMIN_SESSION_SECRET") ?? (isDemo() ? "runevent-demo-session" : null);

const sign = (payload: string, key: string) => createHmac("sha256", key).update(payload).digest("base64url");

const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function checkPassword(given: string) {
  const pw = adminPassword();
  return !!pw && safeEqual(sign(given, "pw"), sign(pw, "pw"));
}

export function startSession(cookies: AstroCookies, user = "admin") {
  const key = secret();
  if (!key) throw new Error("Falta ADMIN_SESSION_SECRET");
  const payload = `${user}.${Date.now() + SESSION_HOURS * 3_600_000}`;
  cookies.set(COOKIE, `${payload}.${sign(payload, key)}`, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

export const endSession = (cookies: AstroCookies) => cookies.delete(COOKIE, { path: "/" });

/** Usuario de la sesión o null si no hay sesión válida. */
export function sessionUser(cookies: AstroCookies): string | null {
  const key = secret();
  const raw = cookies.get(COOKIE)?.value;
  if (!key || !raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const [user, exp, sig] = parts;
  if (!safeEqual(sig, sign(`${user}.${exp}`, key))) return null;
  if (Number(exp) < Date.now()) return null;
  return user;
}

export const unauthorized = () => new Response(JSON.stringify({ error: "No autorizado" }), { status: 401, headers: { "content-type": "application/json" } });
