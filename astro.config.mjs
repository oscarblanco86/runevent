// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";
import vue from "@astrojs/vue";
import netlify from "@astrojs/netlify";

// La URL pública sale de SITE_URL (Netlify) o del valor por defecto de la demo.
const site = process.env.SITE_URL ?? "https://runevent.coderhn.dev";
const isDev = process.argv.includes("dev");

export default defineConfig({
  site,
  trailingSlash: "ignore",
  // Sitio estático por defecto. Las páginas con `export const prerender = false`
  // (inscripción, pagos, panel y /api) se sirven bajo demanda con el adaptador.
  output: "static",
  // En `astro dev` no se carga el adaptador: Astro sirve igual las páginas bajo demanda y así
  // no arranca el emulador de Edge Functions de Netlify (no se usa y falla con algunas versiones de Deno).
  adapter: isDev ? undefined : netlify(),
  integrations: [
    vue(),
    sitemap({ filter: (page) => !/\/(404|admin|pago)/.test(page) }),
  ],
  // Cast: @tailwindcss/vite tipa contra Vite 7 y Astro 5 usa Vite 6 (solo afecta a los tipos).
  vite: { plugins: [/** @type {any} */ (tailwindcss())] },
  build: { inlineStylesheets: "always" },
});
