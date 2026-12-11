import type { EventConfig } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Configuración del evento. Para crear un evento nuevo, edita este archivo y
// los demás de src/data/. Ningún componente tiene textos del evento escritos a mano.
//
// DEMO: "Carrera Valle de Neblina" es un evento FICTICIO creado por CoderHN.
// ─────────────────────────────────────────────────────────────────────────────

// Número de WhatsApp de la demo (llega a CoderHN). En un evento real, pon aquí
// el número del organizador: solo dígitos con código de país.
const demoWhatsapp = ["5", "0", "4", "9", "8", "9", "8", "3", "5", "3", "3"].join("");

export const event: EventConfig = {
  name: "Carrera Valle de Neblina",
  shortName: "Valle de Neblina",
  edition: "2027",
  tagline: "Corre entre pinos, neblina y calles empedradas.",
  description:
    "Carrera de ruta y montaña en Valle de Ángeles, Francisco Morazán. Tres distancias —5K, 10K y medio maratón— con salida y meta en el parque central, hidratación cada 3 km y cronometraje con chip.",
  startDate: "2027-03-14T05:30:00-06:00",
  timezone: "America/Tegucigalpa",
  venue: {
    name: "Parque Central de Valle de Ángeles",
    address: "Parque Central, Barrio El Centro",
    city: "Valle de Ángeles",
    region: "Francisco Morazán",
    country: "Honduras",
    countryCode: "HN",
    lat: 14.15868,
    lng: -87.03856,
  },
  organizer: { name: "Club Neblina Runners (ficticio)", url: "https://runevent.coderhn.dev" },
  contact: {
    email: "inscripciones@example.com",
    whatsapp: demoWhatsapp,
    phoneDisplay: "+504 9898-3533",
  },
  social: [],
  colors: {
    primary: "#0b5d4b",
    onPrimary: "#ffffff",
    accent: "#f2a900",
    onAccent: "#14181f",
    ink: "#14181f",
    paper: "#f7f5f0",
    surface: "#ece7dc",
    muted: "#535b66",
  },
  logo: { src: "/logo.svg", alt: "Carrera Valle de Neblina" },
  hero: {
    image: "/hero-placeholder.svg",
    alt: "Ilustración de montañas con curvas de nivel (imagen de muestra)",
    isPlaceholder: true,
  },
  ogImage: "/og.png",
  registration: {
    open: true,
    closesAt: "2027-03-07T23:59:00-06:00",
    currency: "HNL",
    currencySymbol: "L",
    codePrefix: "VN27",
    shirtSizes: ["XS", "S", "M", "L", "XL", "XXL"],
    shirtCuts: [
      { id: "dama", label: "Corte dama", forBranch: "F" },
      { id: "caballero", label: "Corte caballero", forBranch: "M" },
    ],
    referralSources: ["Redes sociales", "Un amigo o familiar", "Mi club", "Otra carrera", "Radio o TV", "Otro"],
    payment: {
      methods: [
        {
          type: "transferencia",
          bank: "Banco de ejemplo",
          accountName: "Club Neblina Runners",
          accountNumber: "0000-0000-0000",
          accountType: "Cuenta de ahorro en lempiras",
        },
        {
          type: "deposito",
          bank: "Otro banco de ejemplo",
          accountName: "Club Neblina Runners",
          accountNumber: "1111-2222-3333",
          accountType: "Cuenta de cheques en lempiras",
        },
      ],
      deadlineHours: 48,
      instructions: [
        "Realiza la transferencia o el depósito por el monto exacto de tu categoría.",
        "Escribe tu número de documento en la referencia o el concepto.",
        "Envía la foto del comprobante por WhatsApp junto con el resumen de tu inscripción.",
        "Recibirás la confirmación de tu cupo en un plazo máximo de 24 horas hábiles.",
      ],
    },
  },
  logistics: {
    medalMarginPct: 5,
    shirtMarginPct: 5,
    podium: { general: 3, byAgeGroup: 3 },
  },
  runnerInfo: {
    kitPickup: {
      dates: "Viernes 12 y sábado 13 de marzo de 2027, de 9:00 a. m. a 6:00 p. m.",
      place: "Salón comunal de Valle de Ángeles",
      address: "Frente al parque central, Valle de Ángeles",
      requirements: [
        "Documento de identidad original (DNI o pasaporte).",
        "Comprobante de pago o mensaje de confirmación.",
        "Si retiras el kit de otra persona: copia de su documento y carta de autorización firmada.",
      ],
      note: "No se entregan kits el día de la carrera.",
    },
    parking: [
      "Estacionamiento gratuito en el campo de fútbol municipal, a 400 m de la salida.",
      "Las calles alrededor del parque central se cierran desde las 4:30 a. m.",
      "Recomendamos llegar antes de las 5:00 a. m. o compartir vehículo.",
    ],
  },
};

/** Enlace de WhatsApp con mensaje prellenado. */
export const whatsappLink = (phone: string, message: string) =>
  `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
