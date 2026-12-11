import { event } from "./event";

// ─────────────────────────────────────────────────────────────────────────────
// Exoneración de responsabilidad (descargo). El corredor debe aceptarla ANTES
// de ver el formulario: si no la acepta, no puede inscribirse.
//
// IMPORTANTE: si cambias el texto, sube `version`. El servidor guarda con cada
// inscripción la versión y un hash SHA-256 del texto aceptado, y rechaza los
// envíos hechos con una versión vieja (página abierta antes del cambio).
//
// Texto de ejemplo (demo). Para un evento real, que lo revise un abogado.
// ─────────────────────────────────────────────────────────────────────────────

export const waiver = {
  version: "2027-01",
  title: "Exoneración de responsabilidad y declaración de salud",
  paragraphs: [
    `Al inscribirme en ${event.name} ${event.edition} declaro que participo de forma voluntaria y que conozco los riesgos propios de una carrera de ruta y montaña: caídas, lesiones musculares o articulares, deshidratación, golpe de calor, hipotermia, tráfico vehicular en tramos abiertos, terreno irregular, clima adverso y, en casos extremos, eventos cardíacos.`,
    "Declaro que estoy en condiciones físicas y de salud adecuadas para la distancia que elegí, que me he preparado para ella y que no tengo una condición médica que me impida participar. Si tengo dudas sobre mi salud, consultaré a un médico antes de la carrera.",
    "Me comprometo a seguir el reglamento, las indicaciones de jueces, voluntarios, policía y personal médico, a respetar el tiempo límite y a abandonar la carrera si el personal médico lo indica.",
    "Autorizo a la organización a darme atención médica de emergencia y a trasladarme a un centro asistencial si es necesario. Los gastos médicos que no cubra el seguro del evento corren por mi cuenta.",
    "Libero a la organización, patrocinadores, autoridades y voluntarios de toda responsabilidad por lesiones, enfermedades, pérdidas o daños que sufra durante el evento, salvo los que se deban a su negligencia comprobada.",
    "Autorizo el uso de fotografías, videos y resultados del evento en los que aparezca, sin compensación, para la difusión de la carrera.",
    "La inscripción es personal: solo se puede transferir a otra persona en los plazos y condiciones del reglamento. El monto pagado no es reembolsable salvo cancelación del evento por la organización.",
    "Si inscribo a una persona menor de 18 años, declaro ser su madre, padre o tutor legal y acepto estas condiciones en su nombre.",
  ],
} as const;

/** Texto completo tal como se muestra; es lo que se resume con SHA-256. */
export const waiverText = [waiver.title, ...waiver.paragraphs].join("\n\n");
