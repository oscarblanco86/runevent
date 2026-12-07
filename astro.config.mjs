// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";

// La URL pública sale de SITE_URL (Netlify) o del valor por defecto de la demo.
const site = process.env.SITE_URL ?? "https://runevent.coderhn.dev";

export default defineConfig({
  site,
  trailingSlash: "ignore",
  integrations: [sitemap({ filter: (page) => !page.includes("/404") })],
  // Cast: @tailwindcss/vite tipa contra Vite 7 y Astro 5 usa Vite 6 (solo afecta a los tipos).
  vite: { plugins: [/** @type {any} */ (tailwindcss())] },
  build: { inlineStylesheets: "always" },
});
