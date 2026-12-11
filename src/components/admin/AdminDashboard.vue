<script setup lang="ts">
// Panel de inscripciones (isla Vue en /admin/). Recibe la lista inicial del
// servidor y la refresca con GET /api/admin/inscripciones. Los reportes se
// calculan aquí con src/lib/reports.ts (las mismas funciones que el CSV).
import { computed, nextTick, ref } from "vue";
import BarList from "./BarList.vue";
import { ageOn } from "../../lib/calc";
import { effectiveStatus, STATUS_LABEL, type Registration, type RegistrationStatus } from "../../lib/registration";
import { ageBranch, clubs, daily, medals, medical, minors, origin, referral, shirts, summary, waves, type ReportCategory, type Scope } from "../../lib/reports";

const props = defineProps<{
  config: {
    eventName: string;
    raceDate: string;
    timeZone: string;
    closesAt: string;
    currencySymbol: string;
    shirtSizes: string[];
    shirtCuts: { id: string; label: string }[];
    logistics: { medalMarginPct: number; shirtMarginPct: number; podium: { general: number; byAgeGroup: number } };
    categories: ReportCategory[];
    storeKind: string;
    provider: string;
    demo: boolean;
  };
  initial: Registration[];
  user: string;
}>();

const cfg = props.config;
const regs = ref<Registration[]>(props.initial);
const now = ref(new Date());
const loading = ref(false);
const message = ref("");
const tab = ref<"resumen" | "inscritos" | "logistica" | "participantes" | "seguridad">("resumen");
const scope = ref<Scope>("activas");
const medalMargin = ref(cfg.logistics.medalMarginPct);
const shirtMargin = ref(cfg.logistics.shirtMarginPct);
const shirtCategory = ref("");

const money = (n: number) => `${cfg.currencySymbol} ${n.toLocaleString("es-HN")}`;
const pct = (n: number) => `${Math.round(n * 100)} %`;
const catName = (id: string) => cfg.categories.find((c) => c.id === id)?.name ?? id;
const groupLabel = (r: Registration) => cfg.categories.find((c) => c.id === r.categoryId)?.ageGroups.find((g) => g.id === r.ageGroupId)?.label ?? "—";
const cutLabel = (id: string) => cfg.shirtCuts.find((c) => c.id === id)?.label ?? id;
const dt = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("es-HN", { timeZone: cfg.timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "—";
const exportUrl = (tipo: string) => `/api/admin/export?tipo=${tipo}&alcance=${scope.value}`;

async function refresh() {
  loading.value = true;
  try {
    const res = await fetch("/api/admin/inscripciones", { headers: { accept: "application/json" } });
    if (res.status === 401) return location.assign("/admin/login/");
    const data = await res.json();
    regs.value = data.registrations;
    now.value = new Date(data.now);
    message.value = `Datos actualizados (${dt(data.now)}).`;
  } catch {
    message.value = "No se pudo actualizar. Revisa tu conexión.";
  } finally {
    loading.value = false;
  }
}

// ─── Reportes ──────────────────────────────────────────────────────────────
const sum = computed(() => summary(regs.value, cfg.categories, now.value));
const medalRep = computed(() =>
  medals(regs.value, cfg.categories, { scope: scope.value, marginPct: medalMargin.value, podiumGeneral: cfg.logistics.podium.general, podiumByAgeGroup: cfg.logistics.podium.byAgeGroup }, now.value),
);
const shirtRep = computed(() => shirts(regs.value, cfg.shirtSizes, cfg.shirtCuts, { scope: scope.value, marginPct: shirtMargin.value, categoryId: shirtCategory.value || undefined }, now.value));
const ageRep = computed(() => ageBranch(regs.value, cfg.categories, scope.value, now.value));
const originRep = computed(() => origin(regs.value, scope.value, now.value));
const clubRep = computed(() => clubs(regs.value, scope.value, now.value));
const referralRep = computed(() => referral(regs.value, scope.value, now.value));
const dailyRep = computed(() => daily(regs.value, cfg.timeZone));
const minorRep = computed(() => minors(regs.value, cfg.raceDate, scope.value, now.value));
const medicalRep = computed(() => medical(regs.value, scope.value, now.value));
const waveRep = computed(() => waves(regs.value, cfg.categories, scope.value, now.value));
const last7 = computed(() => dailyRep.value.slice(-7).reduce((s, d) => s + d.count, 0));
const daysToClose = computed(() => Math.max(0, Math.ceil((new Date(cfg.closesAt).getTime() - now.value.getTime()) / 86_400_000)));
const projection = computed(() => Math.min(sum.value.capacity, sum.value.occupied + Math.round((last7.value / 7) * daysToClose.value)));

// ─── Gráfico de inscripciones por día ─────────────────────────────────────
const chart = computed(() => {
  const d = dailyRep.value;
  const W = 720;
  const H = 160;
  const max = Math.max(1, ...d.map((x) => x.count));
  const bw = d.length ? W / d.length : W;
  return {
    W,
    H,
    max,
    bars: d.map((x, i) => ({ ...x, x: i * bw + 1, w: Math.max(1, bw - 2), h: (x.count / max) * (H - 4), y: H - (x.count / max) * (H - 4) })),
  };
});
const hoverDay = ref<(typeof chart.value.bars)[number] | null>(null);

// ─── Tabla de inscritos ───────────────────────────────────────────────────
const q = ref("");
const fCat = ref("");
const fStatus = ref<"" | RegistrationStatus>("");
const page = ref(0);
const PAGE = 50;
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const filtered = computed(() => {
  const t = fold(q.value.trim());
  return regs.value
    .filter((r) => !fCat.value || r.categoryId === fCat.value)
    .filter((r) => !fStatus.value || effectiveStatus(r, now.value) === fStatus.value)
    .filter((r) => !t || fold(`${r.firstName} ${r.lastName} ${r.docNumber} ${r.code} ${r.email} ${r.club ?? ""}`).includes(t))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});
const pageRows = computed(() => filtered.value.slice(page.value * PAGE, (page.value + 1) * PAGE));
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE)));
const resetPage = () => (page.value = 0);

const STATUS_STYLE: Record<RegistrationStatus, string> = {
  pagada: "bg-primary text-on-primary",
  pendiente: "bg-accent text-on-accent",
  vencida: "bg-surface text-ink",
  cancelada: "bg-surface text-ink line-through",
  reembolsada: "bg-surface text-ink",
};

// ─── Detalle y acciones ───────────────────────────────────────────────────
const dialog = ref<HTMLDialogElement>();
const current = ref<Registration | null>(null);
const payRef = ref("");
const reason = ref("");
const actionError = ref("");
const needsForce = ref(false);

async function open(r: Registration) {
  current.value = r;
  payRef.value = "";
  reason.value = "";
  actionError.value = "";
  needsForce.value = false;
  await nextTick();
  dialog.value?.showModal();
}

async function act(action: string, extra: Record<string, string> = {}) {
  if (!current.value) return;
  if ((action === "cancelar" || action === "reembolsar") && !confirm(`¿Seguro que quieres ${action} la inscripción ${current.value.code}?`)) return;
  actionError.value = "";
  const res = await fetch(`/api/admin/inscripciones/${current.value.id}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, ...extra }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    actionError.value = data.error ?? "No se pudo aplicar la acción.";
    needsForce.value = !!data.needsForce;
    return;
  }
  const updated = data.registration as Registration;
  regs.value = regs.value.map((r) => (r.id === updated.id ? updated : r));
  current.value = updated;
  needsForce.value = false;
  message.value = `${updated.code}: ${STATUS_LABEL[effectiveStatus(updated, now.value)]}.`;
}
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-6 sm:px-6">
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
      <div>
        <p class="eyebrow">Panel de inscripciones</p>
        <h1 class="text-3xl sm:text-4xl">{{ cfg.eventName }}</h1>
        <p class="mt-1 text-sm text-muted">
          Base de datos: <strong>{{ cfg.storeKind === "postgres" ? "PostgreSQL" : "memoria (demo)" }}</strong> · Pasarela: <strong>{{ cfg.provider }}</strong> · Sesión: {{ user }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <fieldset class="flex rounded-md border-2 border-line p-1 text-sm">
          <legend class="sr-only">Qué inscripciones cuentan en los reportes</legend>
          <label class="cursor-pointer rounded px-3 py-1.5 has-checked:bg-ink has-checked:text-paper" title="Pagadas + pendientes dentro de plazo: para proyectar">
            <input v-model="scope" type="radio" value="activas" class="sr-only" /> Pagadas + pendientes
          </label>
          <label class="cursor-pointer rounded px-3 py-1.5 has-checked:bg-ink has-checked:text-paper" title="Solo cupos pagados: para pedidos en firme">
            <input v-model="scope" type="radio" value="pagadas" class="sr-only" /> Solo pagadas
          </label>
        </fieldset>
        <button type="button" class="btn-ghost min-h-10 px-4 text-sm" :disabled="loading" @click="refresh">{{ loading ? "Actualizando…" : "Actualizar" }}</button>
        <form method="post" action="/api/admin/login">
          <button name="action" value="logout" class="min-h-10 px-2 text-sm underline">Salir</button>
        </form>
      </div>
    </header>
    <p class="sr-only" aria-live="polite">{{ message }}</p>
    <p v-if="cfg.demo" class="mt-3 rounded-md bg-surface p-2 text-sm font-semibold">Demo: inscritos ficticios generados al iniciar el servidor.</p>

    <nav class="mt-4 flex flex-wrap gap-1" aria-label="Secciones del panel">
      <button
        v-for="[id, label] in [['resumen', 'Resumen'], ['inscritos', 'Inscritos'], ['logistica', 'Medallas y camisetas'], ['participantes', 'Participantes'], ['seguridad', 'Menores y salud']] as const"
        :key="id"
        type="button"
        class="rounded-md px-4 py-2 font-semibold"
        :class="tab === id ? 'bg-primary text-on-primary' : 'hover:bg-surface'"
        :aria-current="tab === id ? 'page' : undefined"
        @click="tab = id"
      >
        {{ label }}
      </button>
    </nav>

    <!-- ── Resumen ─────────────────────────────────────────────────────── -->
    <section v-if="tab === 'resumen'" class="mt-6 space-y-8" aria-label="Resumen">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-lg border-2 border-line p-4">
          <p class="text-sm text-muted">Cupos ocupados</p>
          <p class="num font-display text-4xl font-extrabold">{{ sum.occupied }} <span class="text-xl text-muted">/ {{ sum.capacity }}</span></p>
          <p class="text-sm">{{ pct(sum.occupied / sum.capacity) }} · {{ sum.capacity - sum.occupied }} libres</p>
        </div>
        <div class="rounded-lg border-2 border-line p-4">
          <p class="text-sm text-muted">Pagadas</p>
          <p class="num font-display text-4xl font-extrabold">{{ sum.paid }}</p>
          <p class="text-sm">{{ sum.pending }} pendientes de pago</p>
        </div>
        <div class="rounded-lg border-2 border-line p-4">
          <p class="text-sm text-muted">Ingresos cobrados</p>
          <p class="num font-display text-4xl font-extrabold">{{ money(sum.revenuePaid) }}</p>
          <p class="text-sm">{{ money(sum.revenuePending) }} por cobrar</p>
        </div>
        <div class="rounded-lg border-2 border-line p-4">
          <p class="text-sm text-muted">Últimos 7 días</p>
          <p class="num font-display text-4xl font-extrabold">{{ last7 }}</p>
          <p class="text-sm">Proyección al cierre ({{ daysToClose }} días): ~{{ projection }}</p>
        </div>
      </div>

      <div>
        <h2 class="mb-3 text-2xl">Cupo por distancia</h2>
        <div tabindex="0" role="region" aria-labelledby="cupo-cap" class="overflow-x-auto">
          <table class="w-full min-w-[40rem] text-sm">
            <caption id="cupo-cap" class="sr-only">Cupo por distancia</caption>
            <thead class="border-b-2 border-ink text-left">
              <tr><th class="py-2">Distancia</th><th>Ocupación</th><th class="text-right">Pagadas</th><th class="text-right">Pendientes</th><th class="text-right">Libres</th><th class="text-right">Cupo</th><th class="text-right">Cobrado</th></tr>
            </thead>
            <tbody>
              <tr v-for="c in sum.categories" :key="c.id" class="border-b border-line">
                <th scope="row" class="py-3 text-left font-semibold">{{ c.name }}</th>
                <td class="w-[30%] pr-4">
                  <div class="flex h-3 overflow-hidden rounded-[4px] bg-surface" :title="`${c.paid} pagadas, ${c.pending} pendientes de ${c.capacity}`" aria-hidden="true">
                    <span class="bg-primary" :style="{ width: `${(c.paid / c.capacity) * 100}%` }"></span>
                    <span class="ml-[2px] bg-primary/45" :style="{ width: `${(c.pending / c.capacity) * 100}%` }"></span>
                  </div>
                  <span class="num text-xs text-muted">{{ pct(c.pct) }}</span>
                </td>
                <td class="num text-right">{{ c.paid }}</td>
                <td class="num text-right">{{ c.pending }}</td>
                <td class="num text-right font-semibold" :class="c.available === 0 ? 'text-primary' : ''">{{ c.available === 0 ? "Agotado" : c.available }}</td>
                <td class="num text-right">{{ c.capacity }}</td>
                <td class="num text-right">{{ money(c.revenuePaid) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="mt-2 text-xs text-muted">Barra: tono fuerte = pagadas; tono claro = pendientes dentro de plazo. Vencidas: {{ sum.expired }} · canceladas o reembolsadas: {{ sum.cancelled }}.</p>
      </div>

      <div>
        <h2 class="mb-3 text-2xl">Inscripciones por día</h2>
        <figure class="relative rounded-lg border-2 border-line p-4">
          <svg :viewBox="`0 0 ${chart.W} ${chart.H}`" class="h-40 w-full" preserveAspectRatio="none" role="img" :aria-label="`Inscripciones por día; máximo ${chart.max} en un día`" @mouseleave="hoverDay = null">
            <line :x1="0" :x2="chart.W" :y1="chart.H" :y2="chart.H" stroke="currentColor" stroke-opacity=".25" />
            <rect v-for="b in chart.bars" :key="b.date" :x="b.x" :y="b.y" :width="b.w" :height="b.h" rx="2" class="fill-primary" :fill-opacity="hoverDay && hoverDay.date !== b.date ? 0.45 : 1" />
            <rect v-for="b in chart.bars" :key="`hit-${b.date}`" :x="b.x - 1" y="0" :width="b.w + 2" :height="chart.H" fill="transparent" @mouseenter="hoverDay = b"><title>{{ b.date }}: {{ b.count }} (acumulado {{ b.cumulative }})</title></rect>
          </svg>
          <figcaption class="mt-2 flex justify-between text-xs text-muted">
            <span>{{ dailyRep[0]?.date }}</span>
            <span v-if="hoverDay" class="font-semibold text-ink">{{ hoverDay.date }}: {{ hoverDay.count }} nuevas · {{ hoverDay.cumulative }} acumuladas</span>
            <span>{{ dailyRep[dailyRep.length - 1]?.date }}</span>
          </figcaption>
        </figure>
        <details class="mt-2 text-sm">
          <summary class="cursor-pointer font-semibold">Ver como tabla</summary>
          <table class="mt-2 text-sm"><thead><tr><th class="pr-6 text-left">Día</th><th class="pr-6 text-right">Nuevas</th><th class="text-right">Acumulado</th></tr></thead>
            <tbody><tr v-for="d in dailyRep" :key="d.date"><td class="num pr-6">{{ d.date }}</td><td class="num pr-6 text-right">{{ d.count }}</td><td class="num text-right">{{ d.cumulative }}</td></tr></tbody>
          </table>
        </details>
      </div>
    </section>

    <!-- ── Inscritos ───────────────────────────────────────────────────── -->
    <section v-else-if="tab === 'inscritos'" class="mt-6" aria-label="Inscritos">
      <div class="flex flex-wrap items-end gap-3">
        <div class="min-w-64 flex-1">
          <label class="label" for="q">Buscar</label>
          <input id="q" v-model="q" class="field" type="search" placeholder="Nombre, documento, código, correo o club" @input="resetPage" />
        </div>
        <div>
          <label class="label" for="fcat">Distancia</label>
          <select id="fcat" v-model="fCat" class="field" @change="resetPage">
            <option value="">Todas</option>
            <option v-for="c in cfg.categories" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <div>
          <label class="label" for="fst">Estado</label>
          <select id="fst" v-model="fStatus" class="field" @change="resetPage">
            <option value="">Todos</option>
            <option v-for="(l, s) in STATUS_LABEL" :key="s" :value="s">{{ l }}</option>
          </select>
        </div>
        <a class="btn-ghost min-h-12" :href="exportUrl('inscritos')" download>Exportar todo (CSV)</a>
        <a class="btn-ghost min-h-12" :href="exportUrl('kits')" download>Lista de entrega de kits</a>
      </div>
      <p class="mt-3 text-sm text-muted" aria-live="polite">{{ filtered.length }} inscripciones</p>

      <div tabindex="0" role="region" aria-labelledby="regs-cap" class="mt-2 max-h-[70vh] overflow-auto rounded-lg border-2 border-line">
        <table class="w-full min-w-[56rem] border-separate border-spacing-0 text-sm">
          <caption id="regs-cap" class="sr-only">Inscripciones</caption>
          <thead class="sticky top-0 z-10 bg-paper text-left">
            <tr class="[&>th]:border-b-2 [&>th]:border-ink [&>th]:px-3 [&>th]:py-2">
              <th>Corredor</th><th>Código</th><th>Distancia</th><th>Categoría</th><th>Camiseta</th><th>Estado</th><th>Creada</th><th><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in pageRows" :key="r.id" class="[&>*]:border-b [&>*]:border-line [&>*]:px-3 [&>*]:py-2 hover:bg-surface">
              <th scope="row" class="sticky left-0 bg-paper text-left font-semibold">{{ r.lastName }}, {{ r.firstName }}<span class="block text-xs font-normal text-muted">{{ r.docNumber }}</span></th>
              <td class="num">{{ r.code }}</td>
              <td>{{ catName(r.categoryId) }}</td>
              <td>{{ groupLabel(r) }} · {{ r.branch }}</td>
              <td>{{ r.shirtSize }} <span class="text-muted">{{ cutLabel(r.shirtCut).replace("Corte ", "") }}</span></td>
              <td><span class="rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap" :class="STATUS_STYLE[effectiveStatus(r, now)]">{{ STATUS_LABEL[effectiveStatus(r, now)] }}</span></td>
              <td class="num whitespace-nowrap">{{ dt(r.createdAt) }}</td>
              <td><button type="button" class="font-semibold text-primary underline" @click="open(r)">Ver<span class="sr-only"> {{ r.firstName }} {{ r.lastName }}</span></button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mt-3 flex items-center gap-3 text-sm">
        <button type="button" class="btn-ghost min-h-10 px-3" :disabled="page === 0" @click="page--">Anterior</button>
        <span>Página {{ page + 1 }} de {{ pages }}</span>
        <button type="button" class="btn-ghost min-h-10 px-3" :disabled="page >= pages - 1" @click="page++">Siguiente</button>
      </div>
    </section>

    <!-- ── Medallas y camisetas ────────────────────────────────────────── -->
    <section v-else-if="tab === 'logistica'" class="mt-6 space-y-10" aria-label="Medallas y camisetas">
      <div>
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 class="text-2xl">Medallas por distancia</h2>
          <div class="flex flex-wrap items-end gap-3">
            <div>
              <label class="label text-sm" for="mm">Margen de medallas (%)</label>
              <input id="mm" v-model.number="medalMargin" class="field num w-28" type="number" min="0" max="50" />
            </div>
            <a class="btn-ghost min-h-12" :href="exportUrl('medallas')" download>CSV medallas</a>
            <a class="btn-ghost min-h-12" :href="exportUrl('premiacion')" download>CSV premiación</a>
          </div>
        </div>
        <div tabindex="0" role="region" aria-labelledby="med-cap" class="mt-3 overflow-x-auto">
          <table class="w-full min-w-[40rem] text-sm">
            <caption id="med-cap" class="sr-only">Medallas por distancia</caption>
            <thead class="border-b-2 border-ink text-left">
              <tr><th class="py-2">Distancia</th><th class="text-right">Inscritos</th><th class="text-right">Medallas finalista (+{{ medalMargin }} %)</th><th class="text-right">Premios general</th><th class="text-right">Premios por edad</th><th class="text-right">Total premios</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in medalRep.rows" :key="r.id" class="border-b border-line">
                <th scope="row" class="py-2 text-left">{{ r.name }}</th>
                <td class="num text-right">{{ r.registered }}</td>
                <td class="num text-right text-lg font-bold">{{ r.finisher }}</td>
                <td class="num text-right">{{ r.podiumGeneral }}</td>
                <td class="num text-right">{{ r.podiumByGroup }}</td>
                <td class="num text-right font-semibold">{{ r.podiumTotal }} <span class="text-xs font-normal text-muted">de {{ r.podiumMax }} posibles</span></td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="font-bold"><th scope="row" class="py-2 text-left">Total</th><td class="num text-right">{{ medalRep.totals.registered }}</td><td class="num text-right text-lg">{{ medalRep.totals.finisher }}</td><td></td><td></td><td class="num text-right">{{ medalRep.totals.podium }}</td></tr>
            </tfoot>
          </table>
        </div>
        <p class="mt-2 text-xs text-muted">
          Premiación: top {{ cfg.logistics.podium.general }} general por rama y top {{ cfg.logistics.podium.byAgeGroup }} por categoría de edad y rama, sin pasar de los inscritos en cada grupo. Se cuenta como si quien gana la general también recibiera su premio por edad: si tu reglamento no acumula premios, el total real es menor.
        </p>
        <details class="mt-3">
          <summary class="cursor-pointer font-semibold">Detalle de premios por categoría de edad</summary>
          <div class="mt-3 grid gap-4 md:grid-cols-3">
            <table v-for="r in medalRep.rows" :key="r.id" class="text-sm">
              <caption class="text-left font-semibold">{{ r.name }}</caption>
              <thead><tr class="text-left"><th>Categoría</th><th>Rama</th><th class="text-right">Inscritos</th><th class="text-right">Premios</th></tr></thead>
              <tbody><tr v-for="g in r.groups" :key="g.group + g.branch" class="border-b border-line"><td>{{ g.label }}</td><td>{{ g.branch }}</td><td class="num text-right">{{ g.registered }}</td><td class="num text-right font-semibold">{{ g.awards }}</td></tr></tbody>
            </table>
          </div>
        </details>
      </div>

      <div>
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 class="text-2xl">Camisetas por talla y corte</h2>
          <div class="flex flex-wrap items-end gap-3">
            <div>
              <label class="label text-sm" for="sc">Distancia</label>
              <select id="sc" v-model="shirtCategory" class="field">
                <option value="">Todas</option>
                <option v-for="c in cfg.categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>
            <div>
              <label class="label text-sm" for="sm">Margen por talla (%)</label>
              <input id="sm" v-model.number="shirtMargin" class="field num w-28" type="number" min="0" max="50" />
            </div>
            <a class="btn-ghost min-h-12" :href="exportUrl('camisetas')" download>CSV camisetas</a>
          </div>
        </div>
        <div tabindex="0" role="region" aria-labelledby="shirt-cap" class="mt-3 overflow-x-auto">
          <table class="w-full min-w-[36rem] text-sm">
            <caption id="shirt-cap" class="sr-only">Camisetas por talla y corte</caption>
            <thead class="border-b-2 border-ink">
              <tr><th class="py-2 text-left">Corte</th><th v-for="s in shirtRep.sizes" :key="s" class="text-right">{{ s }}</th><th class="text-right">Total</th></tr>
            </thead>
            <tbody>
              <template v-for="r in shirtRep.rows" :key="r.cut">
                <tr class="border-b border-line">
                  <th scope="row" class="py-2 text-left">{{ r.label }}</th>
                  <td v-for="(n, i) in r.counts" :key="i" class="num text-right">{{ n }}</td>
                  <td class="num text-right font-semibold">{{ r.total }}</td>
                </tr>
                <tr class="border-b border-line text-muted">
                  <th scope="row" class="py-1 pl-4 text-left font-normal">a pedir (+{{ shirtMargin }} %)</th>
                  <td v-for="(n, i) in r.withMargin" :key="i" class="num text-right font-semibold text-ink">{{ n }}</td>
                  <td class="num text-right font-semibold text-ink">{{ r.withMargin.reduce((a, b) => a + b, 0) }}</td>
                </tr>
              </template>
            </tbody>
            <tfoot>
              <tr class="font-bold"><th scope="row" class="py-2 text-left">Total inscritos</th><td v-for="(n, i) in shirtRep.colTotals" :key="i" class="num text-right">{{ n }}</td><td class="num text-right">{{ shirtRep.total }}</td></tr>
              <tr class="font-bold"><th scope="row" class="text-left" :colspan="shirtRep.sizes.length + 1">Total a pedir con margen</th><td class="num text-right">{{ shirtRep.totalWithMargin }}</td></tr>
            </tfoot>
          </table>
        </div>
        <p class="mt-2 text-xs text-muted">El margen se redondea hacia arriba en cada talla. Para el pedido en firme usa «Solo pagadas» y suma el margen de las inscripciones que esperas hasta el cierre.</p>
      </div>
    </section>

    <!-- ── Participantes ───────────────────────────────────────────────── -->
    <section v-else-if="tab === 'participantes'" class="mt-6 grid gap-10 lg:grid-cols-2" aria-label="Participantes">
      <div class="lg:col-span-2">
        <h2 class="mb-3 text-2xl">Categorías de edad y rama</h2>
        <div class="grid gap-6 md:grid-cols-3">
          <table v-for="c in ageRep" :key="c.id" class="text-sm">
            <caption class="text-left font-semibold">{{ c.name }} · F {{ c.F }} · M {{ c.M }}</caption>
            <thead><tr class="border-b-2 border-ink text-left"><th>Categoría</th><th class="text-right">F</th><th class="text-right">M</th></tr></thead>
            <tbody><tr v-for="g in c.groups" :key="g.id" class="border-b border-line"><td class="py-1">{{ g.label }}</td><td class="num text-right">{{ g.F }}</td><td class="num text-right">{{ g.M }}</td></tr></tbody>
          </table>
        </div>
      </div>
      <div>
        <h2 class="mb-3 text-2xl">Ciudad de residencia</h2>
        <BarList label="Inscritos por ciudad" :items="originRep.city.map((c) => ({ label: c.label, value: c.count }))" />
        <p class="mt-3 text-sm text-muted">Extranjeros: <strong class="text-ink">{{ originRep.foreign }}</strong> ({{ originRep.nationality.filter((n) => n.label.toLowerCase() !== "honduras").map((n) => `${n.label} ${n.count}`).join(", ") || "ninguno" }}). Útil para patrocinadores, turismo y la alcaldía.</p>
      </div>
      <div>
        <div class="mb-3 flex items-center justify-between gap-3">
          <h2 class="text-2xl">Clubes</h2>
          <a class="text-sm font-semibold text-primary underline" :href="exportUrl('clubes')" download>CSV</a>
        </div>
        <BarList label="Inscritos por club" :items="clubRep.clubs.slice(0, 12).map((c) => ({ label: c.label, value: c.count }))" />
        <p class="mt-3 text-sm text-muted">Sin club: {{ clubRep.withoutClub }}. Sirve para premio por equipos y descuentos grupales.</p>
      </div>
      <div>
        <h2 class="mb-3 text-2xl">Ritmo estimado (oleadas de salida)</h2>
        <div v-for="w in waveRep" :key="w.id" class="mb-5">
          <h3 class="mb-2 text-lg">{{ w.name }} <span class="text-sm font-normal text-muted">· sin estimado: {{ w.noEstimate }}</span></h3>
          <BarList :label="`Ritmo estimado ${w.name}`" :items="w.bands.map((b) => ({ label: b.label, value: b.count }))" />
        </div>
      </div>
      <div>
        <h2 class="mb-3 text-2xl">¿Cómo se enteraron?</h2>
        <BarList label="Cómo se enteraron" :items="referralRep.map((c) => ({ label: c.label, value: c.count }))" />
      </div>
    </section>

    <!-- ── Menores y salud ─────────────────────────────────────────────── -->
    <section v-else class="mt-6 space-y-10" aria-label="Menores y salud">
      <p class="rounded-md border-2 border-ink p-3 text-sm"><strong>Datos sensibles.</strong> Comparte estas listas solo con el equipo médico y de entrega de kits, y bórralas después del evento.</p>
      <div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-2xl">Menores de edad ({{ minorRep.length }})</h2>
          <a class="btn-ghost min-h-10 px-4 text-sm" :href="exportUrl('menores')" download>CSV menores</a>
        </div>
        <p class="mt-1 text-sm text-muted">Verifica en la entrega de kits la autorización firmada por la madre, el padre o el tutor.</p>
        <div tabindex="0" role="region" aria-labelledby="min-cap" class="mt-3 max-h-96 overflow-auto">
          <table class="w-full min-w-[36rem] text-sm">
            <caption id="min-cap" class="sr-only">Menores de edad</caption>
            <thead class="sticky top-0 bg-paper text-left"><tr class="border-b-2 border-ink"><th class="py-2">Corredor</th><th>Edad</th><th>Distancia</th><th>Tutor</th><th>Teléfono tutor</th></tr></thead>
            <tbody><tr v-for="r in minorRep" :key="r.id" class="border-b border-line"><th scope="row" class="py-1 text-left font-semibold">{{ r.lastName }}, {{ r.firstName }}</th><td class="num">{{ r.age }}</td><td>{{ catName(r.categoryId) }}</td><td>{{ r.guardianName }}</td><td class="num">{{ r.guardianPhone }}</td></tr></tbody>
          </table>
        </div>
      </div>
      <div class="grid gap-10 lg:grid-cols-[2fr_1fr]">
        <div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-2xl">Condiciones médicas declaradas ({{ medicalRep.withNotes.length }})</h2>
            <a class="btn-ghost min-h-10 px-4 text-sm" :href="exportUrl('medico')" download>CSV equipo médico</a>
          </div>
          <div tabindex="0" role="region" aria-labelledby="med2-cap" class="mt-3 max-h-96 overflow-auto">
            <table class="w-full min-w-[36rem] text-sm">
              <caption id="med2-cap" class="sr-only">Condiciones médicas</caption>
              <thead class="sticky top-0 bg-paper text-left"><tr class="border-b-2 border-ink"><th class="py-2">Corredor</th><th>Distancia</th><th>Sangre</th><th>Condición</th><th>Emergencia</th></tr></thead>
              <tbody><tr v-for="r in medicalRep.withNotes" :key="r.id" class="border-b border-line"><th scope="row" class="py-1 text-left font-semibold">{{ r.lastName }}, {{ r.firstName }}</th><td>{{ catName(r.categoryId) }}</td><td>{{ r.bloodType ?? "—" }}</td><td>{{ r.medicalNotes }}</td><td class="num">{{ r.emergencyName }} · {{ r.emergencyPhone }}</td></tr></tbody>
            </table>
          </div>
        </div>
        <div>
          <h2 class="mb-3 text-2xl">Tipos de sangre</h2>
          <BarList label="Tipos de sangre" :items="medicalRep.bloodTypes.map((b) => ({ label: b.label, value: b.count }))" />
        </div>
      </div>
    </section>

    <!-- ── Detalle de una inscripción ──────────────────────────────────── -->
    <dialog ref="dialog" class="m-auto w-[min(44rem,calc(100%-2rem))] rounded-lg border-2 border-ink bg-paper p-0 text-ink backdrop:bg-ink/50" aria-labelledby="dlg-title" @close="current = null">
      <div v-if="current" class="max-h-[85vh] overflow-y-auto p-6">
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="eyebrow">{{ current.code }} · {{ STATUS_LABEL[effectiveStatus(current, now)] }}</p>
            <h2 id="dlg-title" class="text-3xl">{{ current.firstName }} {{ current.lastName }}</h2>
          </div>
          <form method="dialog"><button class="btn-ghost min-h-10 px-3 text-sm" aria-label="Cerrar">Cerrar</button></form>
        </div>
        <dl class="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div v-for="[k, v] in [
            ['Distancia', catName(current.categoryId)],
            ['Categoría', `${groupLabel(current)} · ${current.branch}`],
            ['Documento', `${current.docType.toUpperCase()} ${current.docNumber}`],
            ['Nacimiento', `${current.birthDate} (${ageOn(current.birthDate, cfg.raceDate)} años el día de la carrera)`],
            ['Nacionalidad / ciudad', `${current.nationality} · ${current.residenceCity}`],
            ['Correo', current.email],
            ['Teléfono', current.phone],
            ['Camiseta', `${cutLabel(current.shirtCut)} · ${current.shirtSize}`],
            ['Dorsal', current.bibName],
            ['Club', current.club ?? '—'],
            ['Emergencia', `${current.emergencyName} (${current.emergencyRelationship}) · ${current.emergencyPhone}`],
            ['Sangre / salud', `${current.bloodType ?? '—'} · ${current.medicalNotes ?? 'sin condiciones'}`],
            ...(current.guardianName ? [['Tutor', `${current.guardianName} · ${current.guardianDoc} · ${current.guardianPhone}`]] : []),
            ['Precio', money(current.price)],
            ['Pago', current.paidAt ? `${current.paymentProvider} · ${current.paymentReference} · ${dt(current.paidAt)}` : `vence ${dt(current.expiresAt)}`],
            ['Exoneración', `v${current.waiverVersion} · ${dt(current.waiverAcceptedAt)} · ${current.ip ?? 's/IP'}`],
            ['Creada', dt(current.createdAt)],
          ]" :key="k" class="border-b border-line py-1">
            <dt class="text-muted">{{ k }}</dt>
            <dd class="font-semibold break-words">{{ v }}</dd>
          </div>
        </dl>
        <pre v-if="current.adminNote" class="mt-4 rounded bg-surface p-3 text-xs whitespace-pre-wrap">{{ current.adminNote }}</pre>

        <div class="mt-6 space-y-4">
          <form v-if="effectiveStatus(current, now) !== 'pagada'" class="flex flex-wrap items-end gap-3" @submit.prevent="act('marcar_pagada', { reference: payRef, ...(needsForce ? { force: '1' } : {}) })">
            <div class="flex-1">
              <label class="label text-sm" for="payref">N.º de comprobante o transferencia</label>
              <input id="payref" v-model="payRef" class="field" required maxlength="80" autocomplete="off" />
            </div>
            <button class="btn-primary min-h-12">{{ needsForce ? "Confirmar aunque supere el cupo" : "Marcar como pagada" }}</button>
          </form>
          <div class="flex flex-wrap items-end gap-3">
            <div class="flex-1">
              <label class="label text-sm" for="reason">Motivo o nota</label>
              <input id="reason" v-model="reason" class="field" maxlength="200" autocomplete="off" />
            </div>
            <button type="button" class="btn-ghost min-h-12" @click="act('nota', { note: reason })" :disabled="!reason">Guardar nota</button>
            <button v-if="['pendiente', 'pagada'].includes(effectiveStatus(current, now))" type="button" class="btn-ghost min-h-12" @click="act('cancelar', { reason })">Cancelar</button>
            <button v-if="effectiveStatus(current, now) === 'pagada'" type="button" class="btn-ghost min-h-12" @click="act('reembolsar', { reason })">Reembolsada</button>
          </div>
          <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
          <p class="text-xs text-muted">Enlace del corredor: <a class="underline" :href="`/pago/${current.id}/`" target="_blank">/pago/{{ current.id }}/</a></p>
        </div>
      </div>
    </dialog>
  </div>
</template>
