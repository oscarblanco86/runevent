// Configuración del sitio que NO es del evento: navegación, modo demo y la
// franja comercial de CoderHN. En una instancia real para un cliente, pon
// `demo.enabled = false` y `sales.enabled = false`.

const coderhnWhatsapp = ["5", "0", "4", "9", "8", "9", "8", "3", "5", "3", "3"].join("");

export const site = {
  lang: "es-HN",
  ogLocale: "es_HN",
  demo: {
    enabled: true,
    label: "Demo — plantilla de CoderHN",
    /** Texto de la franja superior. */
    text: "Plantilla de CoderHN con un evento ficticio. Las inscripciones y pagos son de prueba.",
    templateName: "RunEvent",
  },
  sales: {
    enabled: true,
    agency: "CoderHN",
    url: "https://coderhn.dev",
    whatsapp: coderhnWhatsapp,
    message: "Hola, vi la demo RunEvent y quiero una web para mi carrera",
    title: "¿Organizas una carrera? Esta web puede ser tuya",
    body: "Inscripciones, rutas con mapa, resultados y calculadoras con los colores y datos de tu evento. Lista en días, no en meses.",
    cta: "Escríbenos por WhatsApp",
  },
  repoUrl: "https://github.com/coderhn-dev/runevent",
  nav: [
    { href: "/categorias/", label: "Categorías" },
    { href: "/rutas/", label: "Rutas" },
    { href: "/resultados/", label: "Resultados" },
    { href: "/calculadoras/", label: "Calculadoras" },
    { href: "/informacion/", label: "Info del corredor" },
  ],
  footerLinks: [
    { href: "/reglamento/", label: "Reglamento" },
    { href: "/privacidad/", label: "Privacidad" },
    { href: "/como-funciona/", label: "Cómo funciona la plantilla" },
  ],
  /** Edición mostrada en la página de resultados. */
  resultsEdition: "2026",
};
