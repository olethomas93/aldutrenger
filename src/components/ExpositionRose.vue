<script setup lang="ts">
import { computed } from "vue";

/** `expositions` is NVE's 8-char mask, starting at north and going clockwise. */
const props = defineProps<{ expositions: string; size?: number }>();

const NAMES = ["N", "NØ", "Ø", "SØ", "S", "SV", "V", "NV"];

const sectors = computed(() =>
  NAMES.map((name, i) => {
    const a0 = ((i * 45 - 22.5 - 90) * Math.PI) / 180;
    const a1 = ((i * 45 + 22.5 - 90) * Math.PI) / 180;
    const r = 40;
    const d = `M50,50 L${50 + r * Math.cos(a0)},${50 + r * Math.sin(a0)} A${r},${r} 0 0 1 ${50 + r * Math.cos(a1)},${50 + r * Math.sin(a1)} Z`;
    return { name, d, on: props.expositions[i] === "1" };
  }),
);

const label = computed(() => {
  const on = sectors.value.filter((s) => s.on).map((s) => s.name);
  return on.length ? `Utsatte himmelretninger: ${on.join(", ")}` : "Ingen utsatte himmelretninger";
});
</script>

<template>
  <svg :width="size ?? 64" :height="size ?? 64" viewBox="0 0 100 100" role="img" :aria-label="label">
    <title>{{ label }}</title>
    <path v-for="s in sectors" :key="s.name" :d="s.d" :class="{ on: s.on }" />
    <text x="50" y="7" text-anchor="middle">N</text>
  </svg>
</template>

<style scoped>
path {
  fill: var(--surface-strong);
  stroke: var(--bg-elevated);
  stroke-width: 2;
}
path.on { fill: #a5b4fc; }
text {
  fill: var(--text-muted);
  font-size: 11px;
  font-weight: 700;
}
</style>
