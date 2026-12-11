// Variables de entorno del servidor. Lee process.env (Netlify, Node) y, si no
// está, import.meta.env (astro dev carga .env ahí). Ver .env.example.

import { site } from "../data/site";

export function env(name: string): string | undefined {
  const fromProcess = typeof process !== "undefined" ? process.env?.[name] : undefined;
  const fromVite = (import.meta as any).env?.[name] as string | undefined;
  const v = fromProcess ?? fromVite;
  return v === "" ? undefined : v;
}

export const isProd = () => env("NODE_ENV") === "production" || env("CONTEXT") === "production";

/** Modo demo: datos de ejemplo, pasarela simulada y contraseña «demo» si no hay otra. */
export const isDemo = () => site.demo.enabled;
