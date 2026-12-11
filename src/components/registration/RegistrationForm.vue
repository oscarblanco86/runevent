<script setup lang="ts">
// Isla Vue de la inscripción (client:load en /inscripcion/).
// Paso 1: exoneración. Si no se acepta, el formulario NO se muestra.
// Paso 2: datos. La validación es la misma del servidor (src/lib/registration.ts).
// Al enviar: POST /api/inscripciones → pasarela (redirect) o /pago/<id>/ (manual).
import { computed, nextTick, reactive, ref, watch } from "vue";
import { ageOn } from "../../lib/calc";
import {
  ageGroupFor,
  BLOOD_TYPES,
  emptyInput,
  RELATIONSHIPS,
  validate,
  type FieldErrors,
  type RegistrationInput,
  type ValidationContext,
} from "../../lib/registration";
import type { AgeGroup, Branch } from "../../data/types";

export interface FormCategory {
  id: string;
  name: string;
  label: string;
  price: number;
  minAge: number;
  left: number;
  ageGroups: AgeGroup[];
}

const props = defineProps<{
  categories: FormCategory[];
  raceDate: string;
  currencySymbol: string;
  shirtSizes: string[];
  shirtCuts: { id: string; label: string; forBranch?: Branch }[];
  referralSources: string[];
  deadlineHours: number;
  waiver: { version: string; title: string; paragraphs: string[] };
  demo: boolean;
  preselect?: string;
}>();

type Key = keyof RegistrationInput;

const step = ref<"waiver" | "declined" | "form">("waiver");
const waiverChecked = ref(false);
const waiverError = ref("");
const form = reactive<RegistrationInput>(emptyInput());
const touched = reactive(new Set<Key>());
const serverErrors = ref<FieldErrors>({});
const showSummary = ref(false);
const submitting = ref(false);
const submitError = ref("");
const announcement = ref("");
const formEl = ref<HTMLFormElement>();
const summaryEl = ref<HTMLElement>();
const formHeading = ref<HTMLElement>();
const declinedEl = ref<HTMLElement>();

const firstAvailable = props.categories.find((c) => c.left > 0 && c.id === props.preselect) ?? props.categories.find((c) => c.left > 0);
form.categoryId = firstAvailable?.id ?? "";

const ctx: ValidationContext = {
  categories: props.categories,
  raceDate: props.raceDate,
  shirtSizes: props.shirtSizes,
  shirtCuts: props.shirtCuts,
  waiverVersion: props.waiver.version,
};

const errors = computed<FieldErrors>(() => ({ ...validate(form, ctx), ...serverErrors.value }));
const visible = (k: Key) => (touched.has(k) || showSummary.value ? errors.value[k] : undefined);
const fieldOrder: Key[] = [
  "categoryId", "firstName", "lastName", "bibName", "docType", "docNumber", "birthDate", "branch", "nationality", "residenceCity",
  "email", "phone", "shirtCut", "shirtSize", "bloodType", "emergencyName", "emergencyRelationship", "emergencyPhone",
  "guardianName", "guardianDoc", "guardianPhone", "estimatedTime", "rulesAccepted", "privacyAccepted", "waiverAccepted",
];
const summaryList = computed(() => fieldOrder.filter((k) => errors.value[k]).map((k) => ({ k, msg: errors.value[k]! })));

/** aria-describedby: la ayuda siempre; el error solo mientras se muestra. */
const describedBy = (k: Key, hint = false) => [hint ? `${k}-h` : "", visible(k) ? `${k}-e` : ""].filter(Boolean).join(" ") || undefined;
const invalid = (k: Key) => (visible(k) ? "true" : "false");

let announceTimer: ReturnType<typeof setTimeout> | undefined;
function touch(k: Key) {
  const wasShown = !!visible(k);
  touched.add(k);
  // Anuncio cortés y un poco después, para no pisar la lectura del siguiente campo.
  if (!wasShown && errors.value[k]) {
    clearTimeout(announceTimer);
    announcement.value = "";
    announceTimer = setTimeout(() => (announcement.value = `Error: ${errors.value[k]}`), 500);
  }
}
const edited = (k: Key) => {
  if (serverErrors.value[k]) {
    const { [k]: _, ...rest } = serverErrors.value;
    serverErrors.value = rest;
  }
};

const cat = computed(() => props.categories.find((c) => c.id === form.categoryId));
const age = computed(() => (/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate) ? ageOn(form.birthDate, props.raceDate) : NaN));
const isMinor = computed(() => !Number.isNaN(age.value) && age.value < 18 && age.value >= 5);
const group = computed(() => (cat.value && !Number.isNaN(age.value) ? ageGroupFor(cat.value.ageGroups, age.value) : undefined));
const money = (n: number) => `${props.currencySymbol} ${n.toLocaleString("es-HN")}`;

// El corte de camiseta se propone según la rama, pero se puede cambiar.
watch(
  () => form.branch,
  (b) => {
    const suggested = props.shirtCuts.find((c) => c.forBranch === b);
    if (suggested && (!form.shirtCut || !touched.has("shirtCut"))) form.shirtCut = suggested.id;
  },
);

async function acceptWaiver() {
  if (!waiverChecked.value) {
    waiverError.value = "Marca la casilla para confirmar que leíste y aceptas la exoneración.";
    return;
  }
  form.waiverAccepted = true;
  form.waiverVersion = props.waiver.version;
  step.value = "form";
  await nextTick();
  formHeading.value?.focus();
  formHeading.value?.scrollIntoView({ block: "start" });
}

async function declineWaiver() {
  step.value = "declined";
  waiverChecked.value = false;
  await nextTick();
  declinedEl.value?.focus();
}

function goTo(k: Key) {
  const el = formEl.value?.querySelector<HTMLElement>(`[name="${k}"]`);
  el?.focus();
}

async function submit() {
  submitError.value = "";
  fieldOrder.forEach((k) => touched.add(k));
  if (summaryList.value.length) {
    showSummary.value = true;
    await nextTick();
    summaryEl.value?.focus();
    return;
  }
  showSummary.value = false;
  submitting.value = true;
  try {
    const res = await fetch("/api/inscripciones", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.next?.url) {
      location.assign(data.next.url);
      return;
    }
    submitError.value = data.error ?? "No pudimos enviar tu inscripción. Inténtalo de nuevo.";
    if (data.fields) {
      serverErrors.value = data.fields;
      showSummary.value = true;
      await nextTick();
      summaryEl.value?.focus();
    }
  } catch {
    submitError.value = "Sin conexión. Revisa tu internet e inténtalo de nuevo; tus datos siguen aquí.";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div>
    <p class="sr-only" aria-live="polite">{{ announcement }}</p>

    <!-- ── Paso 1: exoneración ─────────────────────────────────────────── -->
    <section v-if="step === 'waiver'" aria-labelledby="waiver-title" class="mx-auto max-w-3xl">
      <p class="eyebrow mb-2">Paso 1 de 2</p>
      <h2 id="waiver-title" class="text-3xl sm:text-4xl">{{ waiver.title }}</h2>
      <p class="mt-3 text-muted">Antes de inscribirte, lee y acepta estas condiciones. Sin aceptarlas no es posible continuar.</p>
      <div tabindex="0" role="region" aria-label="Texto de la exoneración" class="mt-6 max-h-[28rem] overflow-y-auto rounded-lg border-2 border-line bg-white p-5 text-[0.98rem]">
        <p class="mb-3 text-xs font-semibold uppercase tracking-widest text-muted">Versión {{ waiver.version }}</p>
        <p v-for="(p, i) in waiver.paragraphs" :key="i" class="mb-3">{{ i + 1 }}. {{ p }}</p>
      </div>
      <label class="mt-6 flex items-start gap-3 text-lg">
        <input
          v-model="waiverChecked"
          type="checkbox"
          name="waiverCheck"
          class="mt-1 size-5 shrink-0 accent-[var(--brand-primary)]"
          :aria-invalid="waiverError ? 'true' : 'false'"
          :aria-describedby="waiverError ? 'waiver-e' : undefined"
          @change="waiverError = ''"
        />
        <span>He leído la exoneración, entiendo los riesgos y la acepto (o la acepto en nombre del menor al que inscribo).</span>
      </label>
      <p v-if="waiverError" id="waiver-e" class="error">{{ waiverError }}</p>
      <div class="mt-6 flex flex-wrap gap-3">
        <button type="button" class="btn-primary text-lg" @click="acceptWaiver">Acepto y quiero continuar</button>
        <button type="button" class="btn-ghost" @click="declineWaiver">No acepto</button>
      </div>
    </section>

    <!-- No aceptó: no hay formulario -->
    <section v-else-if="step === 'declined'" ref="declinedEl" tabindex="-1" class="mx-auto max-w-2xl rounded-lg border-2 border-ink p-6" aria-labelledby="declined-title">
      <h2 id="declined-title" class="text-3xl">No podemos completar tu inscripción</h2>
      <p class="mt-3">Para participar es obligatorio aceptar la exoneración de responsabilidad. Si tienes dudas sobre su contenido, escríbenos antes de inscribirte.</p>
      <button type="button" class="btn-ghost mt-6" @click="step = 'waiver'">Volver a leer la exoneración</button>
    </section>

    <!-- ── Paso 2: datos ───────────────────────────────────────────────── -->
    <div v-else>
      <p class="eyebrow mb-2">Paso 2 de 2</p>
      <h2 ref="formHeading" tabindex="-1" class="mb-2 text-3xl sm:text-4xl">Tus datos</h2>
      <p class="mb-8 text-sm text-muted">
        Exoneración aceptada (versión {{ waiver.version }}).
        <button type="button" class="font-semibold text-primary underline" @click="step = 'waiver'">Volver a leerla</button>
      </p>

      <div v-if="showSummary && summaryList.length" ref="summaryEl" tabindex="-1" class="mb-8 rounded-md border-2 p-4" style="border-color: #b42318" role="alert" aria-labelledby="summary-title">
        <h3 id="summary-title" class="text-xl" style="color: #b42318">Revisa {{ summaryList.length === 1 ? "este campo" : `estos ${summaryList.length} campos` }}:</h3>
        <ul class="mt-2 list-disc pl-6">
          <li v-for="e in summaryList" :key="e.k">
            <a :href="`#f-${e.k}`" class="underline" @click.prevent="goTo(e.k)">{{ e.msg }}</a>
          </li>
        </ul>
      </div>

      <form ref="formEl" novalidate class="grid gap-10 lg:grid-cols-[1fr_20rem]" @submit.prevent="submit">
        <div class="space-y-10">
          <!-- Campo trampa para bots: invisible y fuera del orden de tabulación -->
          <div aria-hidden="true" class="absolute -left-[9999px] h-0 overflow-hidden">
            <label>No llenar <input v-model="form.website" name="website" tabindex="-1" autocomplete="off" /></label>
          </div>

          <fieldset class="space-y-3">
            <legend class="mb-2 font-display text-2xl font-extrabold">Distancia</legend>
            <div class="grid gap-3 sm:grid-cols-3">
              <label
                v-for="c in categories"
                :key="c.id"
                class="relative flex cursor-pointer flex-col rounded-lg border-2 border-line p-4 has-checked:border-primary has-checked:bg-surface has-disabled:cursor-not-allowed has-disabled:opacity-60"
              >
                <input
                  :id="c.id === categories[0].id ? 'f-categoryId' : undefined"
                  v-model="form.categoryId"
                  type="radio"
                  name="categoryId"
                  :value="c.id"
                  :disabled="c.left === 0"
                  class="absolute top-4 right-4 size-5 accent-[var(--brand-primary)]"
                  :aria-invalid="invalid('categoryId')"
                  :aria-describedby="describedBy('categoryId')"
                  @change="touch('categoryId'); edited('categoryId'); touched.has('birthDate') && touch('birthDate')"
                />
                <span class="font-display text-3xl font-extrabold">{{ c.label }}</span>
                <span class="font-semibold">{{ money(c.price) }}</span>
                <span class="text-sm text-muted">Desde {{ c.minAge }} años · {{ c.left > 0 ? `${c.left} cupos` : "Agotado" }}</span>
              </label>
            </div>
            <p v-if="visible('categoryId')" id="categoryId-e" class="error">{{ visible("categoryId") }}</p>
          </fieldset>

          <fieldset class="grid gap-5 sm:grid-cols-2">
            <legend class="mb-2 font-display text-2xl font-extrabold">Datos personales</legend>
            <div>
              <label class="label" for="f-firstName">Nombres</label>
              <input id="f-firstName" v-model="form.firstName" class="field" name="firstName" autocomplete="given-name" maxlength="60" :aria-invalid="invalid('firstName')" :aria-describedby="describedBy('firstName')" @blur="touch('firstName')" />
              <p v-if="visible('firstName')" id="firstName-e" class="error">{{ visible("firstName") }}</p>
            </div>
            <div>
              <label class="label" for="f-lastName">Apellidos</label>
              <input id="f-lastName" v-model="form.lastName" class="field" name="lastName" autocomplete="family-name" maxlength="60" :aria-invalid="invalid('lastName')" :aria-describedby="describedBy('lastName')" @blur="touch('lastName')" />
              <p v-if="visible('lastName')" id="lastName-e" class="error">{{ visible("lastName") }}</p>
            </div>
            <div>
              <label class="label" for="f-docType">Tipo de documento</label>
              <select id="f-docType" v-model="form.docType" class="field" name="docType" @change="touch('docType'); touched.has('docNumber') && touch('docNumber')">
                <option value="dni">DNI (Honduras)</option>
                <option value="pasaporte">Pasaporte</option>
              </select>
            </div>
            <div>
              <label class="label" for="f-docNumber">Número de documento</label>
              <p id="docNumber-h" class="hint mb-1">{{ form.docType === "dni" ? "13 dígitos, con o sin guiones (0801-1990-12345)." : "De 6 a 12 letras o números." }}</p>
              <input id="f-docNumber" v-model="form.docNumber" class="field num" name="docNumber" autocomplete="off" :inputmode="form.docType === 'dni' ? 'numeric' : 'text'" maxlength="20" :aria-invalid="invalid('docNumber')" :aria-describedby="describedBy('docNumber', true)" @blur="touch('docNumber')" @input="edited('docNumber')" />
              <p v-if="visible('docNumber')" id="docNumber-e" class="error">{{ visible("docNumber") }}</p>
            </div>
            <div>
              <label class="label" for="f-birthDate">Fecha de nacimiento</label>
              <p id="birthDate-h" class="hint mb-1">Tu categoría se calcula con tu edad el día de la carrera.</p>
              <input id="f-birthDate" v-model="form.birthDate" class="field num" name="birthDate" type="date" autocomplete="bday" :aria-invalid="invalid('birthDate')" :aria-describedby="describedBy('birthDate', true)" @blur="touch('birthDate')" @change="touch('birthDate')" />
              <p v-if="visible('birthDate')" id="birthDate-e" class="error">{{ visible("birthDate") }}</p>
            </div>
            <fieldset :aria-describedby="describedBy('branch')">
              <legend class="label">Rama</legend>
              <div class="flex gap-6">
                <label class="flex min-h-12 items-center gap-2">
                  <input id="f-branch" v-model="form.branch" type="radio" name="branch" value="F" class="size-5 accent-[var(--brand-primary)]" :aria-invalid="invalid('branch')" @change="touch('branch')" /> Femenina
                </label>
                <label class="flex min-h-12 items-center gap-2">
                  <input v-model="form.branch" type="radio" name="branch" value="M" class="size-5 accent-[var(--brand-primary)]" :aria-invalid="invalid('branch')" @change="touch('branch')" /> Masculina
                </label>
              </div>
              <p v-if="visible('branch')" id="branch-e" class="error">{{ visible("branch") }}</p>
            </fieldset>
            <div>
              <label class="label" for="f-nationality">Nacionalidad</label>
              <input id="f-nationality" v-model="form.nationality" class="field" name="nationality" autocomplete="country-name" maxlength="60" :aria-invalid="invalid('nationality')" :aria-describedby="describedBy('nationality')" @blur="touch('nationality')" />
              <p v-if="visible('nationality')" id="nationality-e" class="error">{{ visible("nationality") }}</p>
            </div>
            <div>
              <label class="label" for="f-residenceCity">Ciudad de residencia</label>
              <input id="f-residenceCity" v-model="form.residenceCity" class="field" name="residenceCity" autocomplete="address-level2" maxlength="80" :aria-invalid="invalid('residenceCity')" :aria-describedby="describedBy('residenceCity')" @blur="touch('residenceCity')" />
              <p v-if="visible('residenceCity')" id="residenceCity-e" class="error">{{ visible("residenceCity") }}</p>
            </div>
            <div>
              <label class="label" for="f-email">Correo electrónico</label>
              <p id="email-h" class="hint mb-1">Te enviaremos la confirmación aquí.</p>
              <input id="f-email" v-model="form.email" class="field" name="email" type="email" autocomplete="email" maxlength="100" :aria-invalid="invalid('email')" :aria-describedby="describedBy('email', true)" @blur="touch('email')" />
              <p v-if="visible('email')" id="email-e" class="error">{{ visible("email") }}</p>
            </div>
            <div>
              <label class="label" for="f-phone">Teléfono / WhatsApp</label>
              <p id="phone-h" class="hint mb-1">8 dígitos, o con código de país (+504…).</p>
              <input id="f-phone" v-model="form.phone" class="field num" name="phone" type="tel" autocomplete="tel" maxlength="20" :aria-invalid="invalid('phone')" :aria-describedby="describedBy('phone', true)" @blur="touch('phone')" />
              <p v-if="visible('phone')" id="phone-e" class="error">{{ visible("phone") }}</p>
            </div>
          </fieldset>

          <fieldset class="grid gap-5 sm:grid-cols-2">
            <legend class="mb-2 font-display text-2xl font-extrabold">Kit y dorsal</legend>
            <div>
              <label class="label" for="f-shirtCut">Corte de camiseta</label>
              <select id="f-shirtCut" v-model="form.shirtCut" class="field" name="shirtCut" :aria-invalid="invalid('shirtCut')" :aria-describedby="describedBy('shirtCut')" @change="touch('shirtCut')" @blur="touch('shirtCut')">
                <option value="">Elige un corte</option>
                <option v-for="c in shirtCuts" :key="c.id" :value="c.id">{{ c.label }}</option>
              </select>
              <p v-if="visible('shirtCut')" id="shirtCut-e" class="error">{{ visible("shirtCut") }}</p>
            </div>
            <div>
              <label class="label" for="f-shirtSize">Talla de camiseta</label>
              <select id="f-shirtSize" v-model="form.shirtSize" class="field" name="shirtSize" :aria-invalid="invalid('shirtSize')" :aria-describedby="describedBy('shirtSize')" @change="touch('shirtSize')" @blur="touch('shirtSize')">
                <option value="">Elige una talla</option>
                <option v-for="s in shirtSizes" :key="s" :value="s">{{ s }}</option>
              </select>
              <p v-if="visible('shirtSize')" id="shirtSize-e" class="error">{{ visible("shirtSize") }}</p>
            </div>
            <div>
              <label class="label" for="f-bibName">Nombre en el dorsal <span class="font-normal text-muted">(opcional)</span></label>
              <p id="bibName-h" class="hint mb-1">Hasta 16 caracteres. Si lo dejas vacío, usamos tu primer nombre.</p>
              <input id="f-bibName" v-model="form.bibName" class="field" name="bibName" autocomplete="nickname" maxlength="16" :aria-invalid="invalid('bibName')" :aria-describedby="describedBy('bibName', true)" @blur="touch('bibName')" />
              <p v-if="visible('bibName')" id="bibName-e" class="error">{{ visible("bibName") }}</p>
            </div>
            <div>
              <label class="label" for="f-club">Club o equipo <span class="font-normal text-muted">(opcional)</span></label>
              <input id="f-club" v-model="form.club" class="field" name="club" autocomplete="organization" maxlength="60" />
            </div>
            <div>
              <label class="label" for="f-estimatedTime">Tiempo estimado <span class="font-normal text-muted">(opcional)</span></label>
              <p id="estimatedTime-h" class="hint mb-1">Formato h:mm, por ejemplo 0:55. Nos ayuda a ordenar la salida.</p>
              <input id="f-estimatedTime" v-model="form.estimatedTime" class="field num" name="estimatedTime" inputmode="numeric" maxlength="8" autocomplete="off" :aria-invalid="invalid('estimatedTime')" :aria-describedby="describedBy('estimatedTime', true)" @blur="touch('estimatedTime')" />
              <p v-if="visible('estimatedTime')" id="estimatedTime-e" class="error">{{ visible("estimatedTime") }}</p>
            </div>
          </fieldset>

          <fieldset class="grid gap-5 sm:grid-cols-2">
            <legend class="mb-2 font-display text-2xl font-extrabold">Salud y contacto de emergencia</legend>
            <div>
              <label class="label" for="f-emergencyName">Nombre del contacto</label>
              <input id="f-emergencyName" v-model="form.emergencyName" class="field" name="emergencyName" autocomplete="off" maxlength="80" :aria-invalid="invalid('emergencyName')" :aria-describedby="describedBy('emergencyName')" @blur="touch('emergencyName')" />
              <p v-if="visible('emergencyName')" id="emergencyName-e" class="error">{{ visible("emergencyName") }}</p>
            </div>
            <div>
              <label class="label" for="f-emergencyRelationship">Parentesco o relación</label>
              <select id="f-emergencyRelationship" v-model="form.emergencyRelationship" class="field" name="emergencyRelationship" :aria-invalid="invalid('emergencyRelationship')" :aria-describedby="describedBy('emergencyRelationship')" @change="touch('emergencyRelationship')" @blur="touch('emergencyRelationship')">
                <option value="">Elige una opción</option>
                <option v-for="r in RELATIONSHIPS" :key="r" :value="r">{{ r }}</option>
              </select>
              <p v-if="visible('emergencyRelationship')" id="emergencyRelationship-e" class="error">{{ visible("emergencyRelationship") }}</p>
            </div>
            <div>
              <label class="label" for="f-emergencyPhone">Teléfono del contacto</label>
              <input id="f-emergencyPhone" v-model="form.emergencyPhone" class="field num" name="emergencyPhone" type="tel" autocomplete="off" maxlength="20" :aria-invalid="invalid('emergencyPhone')" :aria-describedby="describedBy('emergencyPhone')" @blur="touch('emergencyPhone')" />
              <p v-if="visible('emergencyPhone')" id="emergencyPhone-e" class="error">{{ visible("emergencyPhone") }}</p>
            </div>
            <div>
              <label class="label" for="f-bloodType">Tipo de sangre <span class="font-normal text-muted">(opcional)</span></label>
              <select id="f-bloodType" v-model="form.bloodType" class="field" name="bloodType">
                <option value="">No lo sé / prefiero no decir</option>
                <option v-for="b in BLOOD_TYPES" :key="b" :value="b">{{ b }}</option>
              </select>
            </div>
            <div class="sm:col-span-2">
              <label class="label" for="f-medicalNotes">Alergias, medicamentos o condiciones médicas <span class="font-normal text-muted">(opcional)</span></label>
              <p id="medicalNotes-h" class="hint mb-1">Solo lo que el equipo médico deba saber en una emergencia. Lo ve únicamente la organización.</p>
              <textarea id="f-medicalNotes" v-model="form.medicalNotes" class="field min-h-24" name="medicalNotes" maxlength="300" aria-describedby="medicalNotes-h"></textarea>
            </div>
          </fieldset>

          <fieldset v-if="isMinor" class="grid gap-5 rounded-lg bg-surface p-5 sm:grid-cols-2">
            <legend class="float-left mb-2 w-full font-display text-2xl font-extrabold">Madre, padre o tutor</legend>
            <p class="text-sm sm:col-span-2">El día de la carrera tendrás {{ age }} años. Tu madre, padre o tutor debe autorizar la inscripción y firmar en la entrega de kits.</p>
            <div>
              <label class="label" for="f-guardianName">Nombre completo</label>
              <input id="f-guardianName" v-model="form.guardianName" class="field" name="guardianName" autocomplete="off" maxlength="80" :aria-invalid="invalid('guardianName')" :aria-describedby="describedBy('guardianName')" @blur="touch('guardianName')" />
              <p v-if="visible('guardianName')" id="guardianName-e" class="error">{{ visible("guardianName") }}</p>
            </div>
            <div>
              <label class="label" for="f-guardianDoc">Documento</label>
              <input id="f-guardianDoc" v-model="form.guardianDoc" class="field num" name="guardianDoc" autocomplete="off" maxlength="20" :aria-invalid="invalid('guardianDoc')" :aria-describedby="describedBy('guardianDoc')" @blur="touch('guardianDoc')" />
              <p v-if="visible('guardianDoc')" id="guardianDoc-e" class="error">{{ visible("guardianDoc") }}</p>
            </div>
            <div>
              <label class="label" for="f-guardianPhone">Teléfono</label>
              <input id="f-guardianPhone" v-model="form.guardianPhone" class="field num" name="guardianPhone" type="tel" autocomplete="off" maxlength="20" :aria-invalid="invalid('guardianPhone')" :aria-describedby="describedBy('guardianPhone')" @blur="touch('guardianPhone')" />
              <p v-if="visible('guardianPhone')" id="guardianPhone-e" class="error">{{ visible("guardianPhone") }}</p>
            </div>
          </fieldset>

          <fieldset class="space-y-4">
            <legend class="mb-2 font-display text-2xl font-extrabold">Aceptación</legend>
            <div>
              <label for="f-referralSource" class="label">¿Cómo te enteraste de la carrera? <span class="font-normal text-muted">(opcional)</span></label>
              <select id="f-referralSource" v-model="form.referralSource" class="field sm:max-w-sm" name="referralSource">
                <option value="">Prefiero no decir</option>
                <option v-for="s in referralSources" :key="s" :value="s">{{ s }}</option>
              </select>
            </div>
            <label class="flex items-start gap-3">
              <input id="f-rulesAccepted" v-model="form.rulesAccepted" type="checkbox" name="rulesAccepted" class="mt-1 size-5 shrink-0 accent-[var(--brand-primary)]" :aria-invalid="invalid('rulesAccepted')" :aria-describedby="describedBy('rulesAccepted')" @change="touch('rulesAccepted')" />
              <span>He leído y acepto el <a class="font-semibold text-primary underline" href="/reglamento/" target="_blank">reglamento</a> de la carrera.</span>
            </label>
            <p v-if="visible('rulesAccepted')" id="rulesAccepted-e" class="error">{{ visible("rulesAccepted") }}</p>
            <label class="flex items-start gap-3">
              <input id="f-privacyAccepted" v-model="form.privacyAccepted" type="checkbox" name="privacyAccepted" class="mt-1 size-5 shrink-0 accent-[var(--brand-primary)]" :aria-invalid="invalid('privacyAccepted')" :aria-describedby="describedBy('privacyAccepted')" @change="touch('privacyAccepted')" />
              <span>Acepto la <a class="font-semibold text-primary underline" href="/privacidad/" target="_blank">política de privacidad</a> y el tratamiento de mis datos para organizar el evento.</span>
            </label>
            <p v-if="visible('privacyAccepted')" id="privacyAccepted-e" class="error">{{ visible("privacyAccepted") }}</p>
            <label class="flex items-start gap-3">
              <input v-model="form.marketingOptIn" type="checkbox" name="marketingOptIn" class="mt-1 size-5 shrink-0 accent-[var(--brand-primary)]" />
              <span>Quiero recibir noticias de próximas carreras <span class="text-muted">(opcional)</span>.</span>
            </label>
          </fieldset>
        </div>

        <aside class="lg:sticky lg:top-24 lg:self-start">
          <div class="rounded-lg border-2 border-ink p-5 shadow-[6px_6px_0_var(--brand-ink)]">
            <p class="text-sm text-muted">Total a pagar</p>
            <p class="num font-display text-5xl font-extrabold">{{ cat ? money(cat.price) : "—" }}</p>
            <p class="mt-1 text-sm">{{ cat?.name }}</p>
            <p v-if="group" class="mt-1 text-sm text-muted">Categoría: {{ group.label }}{{ form.branch ? ` · ${form.branch === "F" ? "Femenina" : "Masculina"}` : "" }}</p>
            <button type="submit" class="btn-primary mt-5 w-full text-lg" :disabled="submitting" :aria-disabled="submitting">
              {{ submitting ? "Enviando…" : "Inscribirme y pagar" }}
            </button>
            <p v-if="submitError" class="error" role="alert">{{ submitError }}</p>
            <p class="mt-3 text-xs text-muted">Reservamos tu cupo por {{ deadlineHours }} horas. Se confirma cuando recibimos el pago.</p>
            <p v-if="demo" class="mt-3 rounded bg-surface p-2 text-xs font-semibold">Demo: los datos se guardan solo en la memoria del servidor de prueba y el pago es simulado.</p>
          </div>
        </aside>
      </form>
    </div>
  </div>
</template>
