<script setup lang="ts">
// Barras horizontales de una sola serie (color primario de la marca).
// Cada fila muestra el valor como texto: la barra no es la única fuente del dato.
import { computed } from "vue";

const props = defineProps<{
  items: { label: string; value: number; note?: string }[];
  /** Máximo de la escala; por defecto, el mayor valor. */
  max?: number;
  label: string;
  format?: (n: number) => string;
}>();

const top = computed(() => props.max ?? Math.max(1, ...props.items.map((i) => i.value)));
const fmt = (n: number) => (props.format ? props.format(n) : n.toLocaleString("es-HN"));
</script>

<template>
  <ul class="space-y-2" :aria-label="label">
    <li v-for="it in items" :key="it.label" class="grid grid-cols-[minmax(7rem,12rem)_1fr_auto] items-center gap-3 text-sm" :title="`${it.label}: ${fmt(it.value)}${it.note ? ` · ${it.note}` : ''}`">
      <span class="truncate">{{ it.label }}</span>
      <span class="h-3 rounded-r-[4px] bg-surface" aria-hidden="true">
        <span class="block h-full rounded-r-[4px] bg-primary" :style="{ width: `${Math.min(100, (it.value / top) * 100)}%` }"></span>
      </span>
      <span class="num text-right font-semibold">{{ fmt(it.value) }}<span v-if="it.note" class="ml-1 font-normal text-muted">{{ it.note }}</span></span>
    </li>
  </ul>
</template>
