// Modelo y validación de la inscripción. Funciones puras: las usan el
// formulario (Vue, en el navegador) y la API (servidor). El servidor SIEMPRE
// vuelve a validar: lo que valida el navegador es solo para ayudar al corredor.

import { ageOn } from "./calc";
import type { AgeGroup, Branch } from "../data/types";

export type DocType = "dni" | "pasaporte";

export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

export const RELATIONSHIPS = ["Madre o padre", "Pareja", "Hija o hijo", "Hermana o hermano", "Amistad", "Otro familiar", "Otro"] as const;

/** Lo que envía el formulario. Todo string para que el formulario sea simple. */
export interface RegistrationInput {
  categoryId: string;
  firstName: string;
  lastName: string;
  bibName: string;
  docType: DocType | string;
  docNumber: string;
  birthDate: string;
  branch: Branch | "";
  nationality: string;
  residenceCity: string;
  email: string;
  phone: string;
  shirtCut: string;
  shirtSize: string;
  club: string;
  bloodType: string;
  medicalNotes: string;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
  guardianName: string;
  guardianDoc: string;
  guardianPhone: string;
  /** Tiempo estimado h:mm o h:mm:ss (opcional): sirve para ordenar oleadas de salida. */
  estimatedTime: string;
  referralSource: string;
  waiverVersion: string;
  waiverAccepted: boolean;
  rulesAccepted: boolean;
  privacyAccepted: boolean;
  marketingOptIn: boolean;
  /** Campo trampa: los humanos no lo ven; si viene con texto, es un bot. */
  website?: string;
}

export const emptyInput = (): RegistrationInput => ({
  categoryId: "",
  firstName: "",
  lastName: "",
  bibName: "",
  docType: "dni",
  docNumber: "",
  birthDate: "",
  branch: "",
  nationality: "Honduras",
  residenceCity: "",
  email: "",
  phone: "",
  shirtCut: "",
  shirtSize: "",
  club: "",
  bloodType: "",
  medicalNotes: "",
  emergencyName: "",
  emergencyRelationship: "",
  emergencyPhone: "",
  guardianName: "",
  guardianDoc: "",
  guardianPhone: "",
  estimatedTime: "",
  referralSource: "",
  waiverVersion: "",
  waiverAccepted: false,
  rulesAccepted: false,
  privacyAccepted: false,
  marketingOptIn: false,
  website: "",
});

/** Lo mínimo de cada categoría que necesita la validación. */
export interface CategoryRule {
  id: string;
  name: string;
  price: number;
  minAge: number;
  ageGroups: AgeGroup[];
}

export interface ValidationContext {
  categories: CategoryRule[];
  /** Fecha de la carrera (ISO); la edad se calcula a ese día. */
  raceDate: string;
  shirtSizes: string[];
  shirtCuts: { id: string }[];
  waiverVersion: string;
  /** Fecha de hoy (ISO) para rechazar nacimientos futuros; por defecto, ahora. */
  today?: string;
}

/** Datos ya limpios y listos para guardar. */
export interface NormalizedRegistration {
  categoryId: string;
  ageGroupId: string | null;
  branch: Branch;
  firstName: string;
  lastName: string;
  bibName: string;
  docType: DocType;
  docNumber: string;
  birthDate: string;
  nationality: string;
  residenceCity: string;
  email: string;
  phone: string;
  shirtCut: string;
  shirtSize: string;
  club: string | null;
  bloodType: string | null;
  medicalNotes: string | null;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
  guardianName: string | null;
  guardianDoc: string | null;
  guardianPhone: string | null;
  estimatedMinutes: number | null;
  referralSource: string | null;
  marketingOptIn: boolean;
  waiverVersion: string;
}

export type FieldErrors = Partial<Record<keyof RegistrationInput, string>>;

const PHONE = /^(\+?\d{1,3}[\s-]?)?\d{4}[\s-]?\d{4}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DNI = /^\d{4}-?\d{4}-?\d{5}$/;
const PASSPORT = /^[A-Za-z0-9]{6,12}$/;

const clean = (s: unknown, max = 200) =>
  String(s ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const digits = (s: string) => s.replace(/\D/g, "");

/** "1:05" o "1:05:30" → minutos. NaN si no es válido. */
export function parseEstimated(s: string): number {
  const m = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/.exec(s.trim());
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0);
}

export const ageGroupFor = (groups: AgeGroup[], age: number) =>
  groups.find((g) => age >= g.min && (g.max === undefined || age <= g.max));

export const isMinorAt = (birthDate: string, raceDate: string) => ageOn(birthDate, raceDate) < 18;

/** Valida todos los campos. Devuelve un mensaje por campo con error. */
export function validate(input: RegistrationInput, ctx: ValidationContext): FieldErrors {
  const e: FieldErrors = {};
  const v = (k: keyof RegistrationInput) => clean(input[k] as string, 400);
  const cat = ctx.categories.find((c) => c.id === input.categoryId);

  if (!input.waiverAccepted) e.waiverAccepted = "Debes aceptar la exoneración de responsabilidad para inscribirte.";
  else if (input.waiverVersion !== ctx.waiverVersion)
    e.waiverAccepted = "La exoneración cambió desde que abriste la página. Recárgala y vuelve a leerla.";

  if (!cat) e.categoryId = "Elige una distancia.";
  if (v("firstName").length < 2) e.firstName = "Escribe tus nombres.";
  if (v("lastName").length < 2) e.lastName = "Escribe tus apellidos.";
  if (v("bibName").length > 16) e.bibName = "El nombre del dorsal admite hasta 16 caracteres.";

  const doc = v("docNumber");
  if (!doc) e.docNumber = "Escribe tu número de documento.";
  else if (input.docType === "dni" && !DNI.test(doc)) e.docNumber = "El DNI debe tener 13 dígitos (por ejemplo 0801-1990-12345).";
  else if (input.docType === "pasaporte" && !PASSPORT.test(doc)) e.docNumber = "El pasaporte debe tener de 6 a 12 letras o números.";
  else if (input.docType !== "dni" && input.docType !== "pasaporte") e.docType = "Elige el tipo de documento.";

  let age = NaN;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.birthDate)) e.birthDate = "Escribe tu fecha de nacimiento.";
  else {
    age = ageOn(input.birthDate, ctx.raceDate);
    const today = (ctx.today ?? new Date().toISOString()).slice(0, 10);
    if (input.birthDate > today || age > 99 || age < 5) e.birthDate = "Revisa tu fecha de nacimiento.";
    else if (cat && age < cat.minAge) e.birthDate = `La ${cat.name} es desde ${cat.minAge} años; el día de la carrera tendrás ${age}.`;
  }

  if (input.branch !== "F" && input.branch !== "M") e.branch = "Elige tu rama.";
  if (v("nationality").length < 3) e.nationality = "Escribe tu nacionalidad.";
  if (v("residenceCity").length < 2) e.residenceCity = "Escribe tu ciudad de residencia.";
  if (!EMAIL.test(v("email"))) e.email = "Escribe un correo válido (nombre@dominio.com).";
  if (!PHONE.test(v("phone"))) e.phone = "Escribe un teléfono de 8 dígitos (o con código de país).";
  if (!ctx.shirtCuts.some((c) => c.id === input.shirtCut)) e.shirtCut = "Elige el corte de camiseta.";
  if (!ctx.shirtSizes.includes(input.shirtSize)) e.shirtSize = "Elige tu talla de camiseta.";
  if (input.bloodType && !(BLOOD_TYPES as readonly string[]).includes(input.bloodType)) e.bloodType = "Elige un tipo de sangre de la lista.";

  if (v("emergencyName").length < 3) e.emergencyName = "Escribe el nombre de tu contacto de emergencia.";
  if (!v("emergencyRelationship")) e.emergencyRelationship = "Indica el parentesco o relación.";
  if (!PHONE.test(v("emergencyPhone"))) e.emergencyPhone = "Escribe el teléfono de tu contacto de emergencia.";
  else if (digits(v("emergencyPhone")).slice(-8) === digits(v("phone")).slice(-8)) e.emergencyPhone = "Usa un número distinto al tuyo.";

  // Menores de edad: datos de la madre, el padre o el tutor.
  if (!Number.isNaN(age) && age < 18) {
    if (v("guardianName").length < 5) e.guardianName = "Escribe el nombre completo de tu madre, padre o tutor.";
    if (digits(v("guardianDoc")).length < 6) e.guardianDoc = "Escribe el documento de tu madre, padre o tutor.";
    if (!PHONE.test(v("guardianPhone"))) e.guardianPhone = "Escribe el teléfono de tu madre, padre o tutor.";
  }

  if (input.estimatedTime && Number.isNaN(parseEstimated(input.estimatedTime)))
    e.estimatedTime = "Usa el formato h:mm (por ejemplo 0:55 o 2:10).";

  if (!input.rulesAccepted) e.rulesAccepted = "Debes aceptar el reglamento.";
  if (!input.privacyAccepted) e.privacyAccepted = "Debes aceptar la política de privacidad.";
  return e;
}

/** Valida y normaliza. El servidor guarda solo lo que devuelve esta función. */
export function normalize(
  input: RegistrationInput,
  ctx: ValidationContext,
): { ok: true; value: NormalizedRegistration; price: number } | { ok: false; errors: FieldErrors } {
  const errors = validate(input, ctx);
  if (Object.keys(errors).length) return { ok: false, errors };
  const cat = ctx.categories.find((c) => c.id === input.categoryId)!;
  const age = ageOn(input.birthDate, ctx.raceDate);
  const minor = age < 18;
  const opt = (s: string, max = 200) => clean(s, max) || null;
  const docType = input.docType as DocType;
  const est = input.estimatedTime ? parseEstimated(input.estimatedTime) : NaN;
  return {
    ok: true,
    price: cat.price,
    value: {
      categoryId: cat.id,
      ageGroupId: ageGroupFor(cat.ageGroups, age)?.id ?? null,
      branch: input.branch as Branch,
      firstName: clean(input.firstName, 60),
      lastName: clean(input.lastName, 60),
      bibName: clean(input.bibName, 16) || clean(input.firstName, 60).split(" ")[0].slice(0, 16),
      docType,
      // Documento sin guiones ni espacios: así se detectan duplicados.
      docNumber: docType === "dni" ? digits(input.docNumber) : clean(input.docNumber, 12).toUpperCase(),
      birthDate: input.birthDate,
      nationality: clean(input.nationality, 60),
      residenceCity: clean(input.residenceCity, 80),
      email: clean(input.email, 100).toLowerCase(),
      phone: clean(input.phone, 20),
      shirtCut: input.shirtCut,
      shirtSize: input.shirtSize,
      club: opt(input.club, 60),
      bloodType: input.bloodType || null,
      medicalNotes: opt(input.medicalNotes, 300),
      emergencyName: clean(input.emergencyName, 80),
      emergencyRelationship: clean(input.emergencyRelationship, 40),
      emergencyPhone: clean(input.emergencyPhone, 20),
      guardianName: minor ? opt(input.guardianName, 80) : null,
      guardianDoc: minor ? opt(input.guardianDoc, 20) : null,
      guardianPhone: minor ? opt(input.guardianPhone, 20) : null,
      estimatedMinutes: Number.isNaN(est) ? null : Math.round(est),
      referralSource: opt(input.referralSource, 40),
      marketingOptIn: Boolean(input.marketingOptIn),
      waiverVersion: input.waiverVersion,
    },
  };
}

// ─── Registro guardado ──────────────────────────────────────────────────────

/**
 * Estados de una inscripción:
 * - pendiente: cupo reservado, esperando pago hasta `expiresAt`.
 * - pagada: pago confirmado (pasarela o conciliación manual). Cupo firme.
 * - vencida: pasó `expiresAt` sin pago; el cupo se liberó.
 * - cancelada: anulada por la organización o a pedido del corredor.
 * - reembolsada: se devolvió el dinero.
 */
export type RegistrationStatus = "pendiente" | "pagada" | "vencida" | "cancelada" | "reembolsada";

export const STATUS_LABEL: Record<RegistrationStatus, string> = {
  pendiente: "Pendiente de pago",
  pagada: "Pagada",
  vencida: "Vencida",
  cancelada: "Cancelada",
  reembolsada: "Reembolsada",
};

export interface Registration extends NormalizedRegistration {
  id: string;
  /** Código corto para el corredor y la referencia bancaria (VN27-00042). */
  code: string;
  edition: string;
  price: number;
  currency: string;
  status: RegistrationStatus;
  expiresAt: string | null;
  paidAt: string | null;
  paymentProvider: string | null;
  paymentReference: string | null;
  waiverHash: string;
  waiverAcceptedAt: string;
  rulesAcceptedAt: string;
  privacyAcceptedAt: string;
  ip: string | null;
  userAgent: string | null;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Estado real a una fecha: una pendiente con plazo vencido cuenta como vencida. */
export const effectiveStatus = (r: Pick<Registration, "status" | "expiresAt">, now = new Date()): RegistrationStatus =>
  r.status === "pendiente" && r.expiresAt && new Date(r.expiresAt) < now ? "vencida" : r.status;

/** ¿Ocupa cupo? Pagadas y pendientes dentro de plazo. */
export const holdsSpot = (r: Pick<Registration, "status" | "expiresAt">, now = new Date()) => {
  const s = effectiveStatus(r, now);
  return s === "pagada" || s === "pendiente";
};
