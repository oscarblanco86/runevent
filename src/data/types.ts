// Tipos del modelo de datos. Los componentes solo leen de estos objetos:
// cambiar de evento = cambiar archivos en src/data/ y public/routes/.

export type Branch = "F" | "M";

export interface BrandColors {
  /** Color principal (botones, encabezados). Debe tener contraste AA con `onPrimary`. */
  primary: string;
  /** Texto sobre `primary`. */
  onPrimary: string;
  /** Color de acento (dorsales, resaltados). Debe tener contraste AA con `onAccent`. */
  accent: string;
  onAccent: string;
  /** Texto principal y fondo de página. */
  ink: string;
  paper: string;
  /** Superficie secundaria (tarjetas, franjas). */
  surface: string;
  /** Texto secundario; debe tener contraste AA sobre `paper` y `surface`. */
  muted: string;
}

export interface PaymentMethod {
  type: "transferencia" | "deposito";
  bank: string;
  accountName: string;
  accountNumber: string;
  accountType: string;
}

export interface EventConfig {
  name: string;
  shortName: string;
  edition: string;
  tagline: string;
  description: string;
  /** Fecha y hora de la primera salida, con zona horaria (ISO 8601). */
  startDate: string;
  timezone: string;
  venue: {
    name: string;
    address: string;
    city: string;
    region: string;
    country: string;
    countryCode: string;
    lat: number;
    lng: number;
  };
  organizer: { name: string; url: string };
  contact: {
    email: string;
    /** Solo dígitos con código de país, p. ej. 50499998888. */
    whatsapp: string;
    phoneDisplay: string;
  };
  social: { label: string; url: string }[];
  colors: BrandColors;
  logo: { src: string; alt: string };
  hero: { image: string; alt: string; isPlaceholder: boolean };
  ogImage: string;
  registration: {
    open: boolean;
    closesAt: string;
    currency: string;
    currencySymbol: string;
    /** Prefijo del código de inscripción que ve el corredor (p. ej. VN27-00042). */
    codePrefix: string;
    shirtSizes: string[];
    /** Cortes de camiseta. `forBranch` preselecciona el corte según la rama. */
    shirtCuts: { id: string; label: string; forBranch?: Branch }[];
    /** Opciones de «¿Cómo te enteraste?». */
    referralSources: string[];
    payment: {
      methods: PaymentMethod[];
      /** Plazo para pagar tras inscribirse. */
      deadlineHours: number;
      instructions: string[];
    };
  };
  /** Parámetros de logística para los reportes del panel. */
  logistics: {
    /** Porcentaje extra de medallas de finalista sobre los inscritos (reposición, invitados). */
    medalMarginPct: number;
    /** Porcentaje extra de camisetas por talla. */
    shirtMarginPct: number;
    /** Lugares premiados: general por rama y por categoría de edad y rama. */
    podium: { general: number; byAgeGroup: number };
  };
  /** Información práctica para el corredor. */
  runnerInfo: {
    kitPickup: { dates: string; place: string; address: string; requirements: string[]; note?: string };
    parking: string[];
  };
}

export interface AgeGroup {
  id: string;
  label: string;
  min: number;
  max?: number;
}

export interface Category {
  /** Identificador estable; también es el nombre del GPX: public/routes/<id>.gpx */
  id: string;
  name: string;
  distanceKm: number;
  price: number;
  capacity: number;
  /** Inscritos a la fecha (dato estático en la demo). */
  registered: number;
  minAge: number;
  startTime: string;
  /** Tiempo límite en minutos. */
  cutoffMinutes: number;
  surface: string;
  summary: string;
  ageGroups: AgeGroup[];
  includes: string[];
  /** Puntos de interés de la ruta: km aproximado sobre el trazado. */
  waypoints: { km: number; type: "salida" | "meta" | "hidratacion" | "medico" | "giro"; label: string }[];
  featured?: boolean;
}

export interface ResultRow {
  bib: number;
  name: string;
  category: string;
  branch: Branch;
  ageGroup: string;
  /** Tiempo oficial en segundos. */
  time: number;
}

export interface FaqItem {
  q: string;
  a: string;
  /** Mostrar en el resumen de la página de inicio. */
  home?: boolean;
}

export interface ScheduleItem {
  time: string;
  title: string;
  detail?: string;
}

export interface Sponsor {
  name: string;
  tier: "oro" | "plata" | "aliado";
  logo: string;
  url?: string;
}
