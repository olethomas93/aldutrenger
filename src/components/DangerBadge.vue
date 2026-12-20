<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(defineProps<{ level: number; size?: number }>(), { size: 40 });

// Colors follow the European avalanche danger scale used by Varsom.
const COLORS = ["#475569", "#56b74b", "#ffd11a", "#f7931e", "#e3311b", "#111111"];
const INK = ["#fff", "#0b1a07", "#2b2300", "#2e1700", "#fff", "#fff"];

const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${props.size * 0.5}px`,
  background: COLORS[props.level] ?? COLORS[0],
  color: INK[props.level] ?? "#fff",
  boxShadow: props.level === 5 ? "inset 0 0 0 2px #e3311b" : `0 0 ${props.size / 2}px -4px ${COLORS[props.level]}`,
}));
</script>

<template>
  <span class="badge" :style="style" :aria-label="`Faregrad ${level}`">
    {{ level > 0 ? level : "–" }}
  </span>
</template>

<style scoped>
.badge {
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
  border-radius: 28%;
  font-family: var(--font-display);
  font-weight: 700;
  line-height: 1;
}
</style>
