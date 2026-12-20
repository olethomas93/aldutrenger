<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import type { TideExtreme, TidePoint } from "@/api/tide";
import { formatHour, formatTime } from "@/utils/format";

const props = defineProps<{ curve: TidePoint[]; extremes: TideExtreme[] }>();

const el = ref<HTMLDivElement>();
const width = ref(600);
const HEIGHT = 220;
const PAD = { top: 28, right: 16, bottom: 28, left: 40 };

let observer: ResizeObserver | undefined;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => (width.value = entry.contentRect.width));
  if (el.value) observer.observe(el.value);
});
onUnmounted(() => observer?.disconnect());

const t0 = computed(() => props.curve[0]?.time.getTime() ?? 0);
const t1 = computed(() => props.curve.at(-1)?.time.getTime() ?? 1);

const yDomain = computed(() => {
  const values = props.curve.map((p) => p.value);
  const lo = Math.floor((Math.min(...values) - 10) / 50) * 50;
  const hi = Math.ceil((Math.max(...values) + 10) / 50) * 50;
  return [lo, hi] as const;
});

const x = (t: number) =>
  PAD.left + ((t - t0.value) / (t1.value - t0.value)) * (width.value - PAD.left - PAD.right);
const y = (v: number) => {
  const [lo, hi] = yDomain.value;
  return PAD.top + (1 - (v - lo) / (hi - lo)) * (HEIGHT - PAD.top - PAD.bottom);
};

const linePath = computed(() =>
  props.curve.map((p, i) => `${i ? "L" : "M"}${x(p.time.getTime()).toFixed(1)},${y(p.value).toFixed(1)}`).join(""),
);
const areaPath = computed(() => {
  const base = HEIGHT - PAD.bottom;
  return `${linePath.value}L${x(t1.value)},${base}L${x(t0.value)},${base}Z`;
});

const yTicks = computed(() => {
  const [lo, hi] = yDomain.value;
  const step = hi - lo > 200 ? 100 : 50;
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);
  return ticks;
});

const xTicks = computed(() => {
  const ticks: Date[] = [];
  const d = new Date(t0.value);
  d.setMinutes(0, 0, 0);
  d.setHours(Math.ceil(d.getHours() / 3) * 3);
  for (; d.getTime() <= t1.value; d.setHours(d.getHours() + 3)) {
    if (d.getTime() >= t0.value) ticks.push(new Date(d));
  }
  return width.value < 420 ? ticks.filter((_, i) => i % 2 === 0) : ticks;
});

/** Curve value at time t (linear interpolation), so extreme markers sit on the drawn line. */
function curveAt(t: number): number {
  const c = props.curve;
  const i = c.findIndex((p) => p.time.getTime() >= t);
  if (i <= 0) return c[Math.max(i, 0)].value;
  const a = c[i - 1];
  const b = c[i];
  const f = (t - a.time.getTime()) / (b.time.getTime() - a.time.getTime());
  return a.value + (b.value - a.value) * f;
}

const nowX = computed(() => x(Date.now()));
const visibleExtremes = computed(() =>
  props.extremes
    .filter((e) => e.time.getTime() >= t0.value && e.time.getTime() <= t1.value)
    .map((e) => ({ ...e, cy: y(curveAt(e.time.getTime())) })),
);

// Hover / keyboard crosshair
const active = ref<number | null>(null);
const activePoint = computed(() => (active.value === null ? null : props.curve[active.value]));

function onPointer(ev: PointerEvent) {
  const rect = (ev.currentTarget as SVGElement).getBoundingClientRect();
  const px = ev.clientX - rect.left;
  const t = t0.value + ((px - PAD.left) / (width.value - PAD.left - PAD.right)) * (t1.value - t0.value);
  let best = 0;
  props.curve.forEach((p, i) => {
    if (Math.abs(p.time.getTime() - t) < Math.abs(props.curve[best].time.getTime() - t)) best = i;
  });
  active.value = best;
}

function onKey(ev: KeyboardEvent) {
  if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
  ev.preventDefault();
  const start = active.value ?? props.curve.findIndex((p) => p.time.getTime() >= Date.now());
  const next = start + (ev.key === "ArrowRight" ? 1 : -1);
  active.value = Math.min(Math.max(next, 0), props.curve.length - 1);
}

const tooltipStyle = computed(() => {
  if (!activePoint.value) return {};
  const px = x(activePoint.value.time.getTime());
  const flip = px > width.value - 120;
  return { left: `${px}px`, transform: `translateX(${flip ? "calc(-100% - 12px)" : "12px"})` };
});
</script>

<template>
  <div ref="el" class="chart">
    <svg
      :width="width"
      :height="HEIGHT"
      role="img"
      aria-label="Vannstand de neste timene. Bruk piltastene for å lese av verdier."
      tabindex="0"
      @pointermove="onPointer"
      @pointerleave="active = null"
      @keydown="onKey"
      @blur="active = null"
    >
      <defs>
        <linearGradient id="tide-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--sea)" stop-opacity="0.22" />
          <stop offset="1" stop-color="var(--sea)" stop-opacity="0.02" />
        </linearGradient>
      </defs>

      <g class="grid">
        <g v-for="v in yTicks" :key="v">
          <line :x1="PAD.left" :x2="width - PAD.right" :y1="y(v)" :y2="y(v)" />
          <text :x="PAD.left - 8" :y="y(v)" text-anchor="end" dominant-baseline="middle">{{ v }}</text>
        </g>
        <text v-for="t in xTicks" :key="t.getTime()" :x="x(t.getTime())" :y="HEIGHT - 8" text-anchor="middle">
          {{ formatHour(t) }}
        </text>
      </g>

      <path :d="areaPath" fill="url(#tide-fill)" />
      <path :d="linePath" class="line" />

      <g class="now">
        <line :x1="nowX" :x2="nowX" :y1="PAD.top - 10" :y2="HEIGHT - PAD.bottom" />
        <text :x="nowX" :y="PAD.top - 14" text-anchor="middle">Nå</text>
      </g>

      <g v-for="e in visibleExtremes" :key="e.time.getTime()" class="extreme">
        <circle :cx="x(e.time.getTime())" :cy="e.cy" r="5" />
        <text
          :x="x(e.time.getTime())"
          :y="e.kind === 'high' ? e.cy - 12 : e.cy + 20"
          text-anchor="middle"
        >
          {{ formatTime(e.time) }}
        </text>
      </g>

      <g v-if="activePoint" class="cursor">
        <line :x1="x(activePoint.time.getTime())" :x2="x(activePoint.time.getTime())" :y1="PAD.top" :y2="HEIGHT - PAD.bottom" />
        <circle :cx="x(activePoint.time.getTime())" :cy="y(activePoint.value)" r="5" />
      </g>
    </svg>

    <div v-if="activePoint" class="tooltip" :style="tooltipStyle" role="status">
      <span class="tt-time">kl. {{ formatTime(activePoint.time) }}</span>
      <span class="tt-value">{{ Math.round(activePoint.value) }} cm</span>
    </div>
  </div>
</template>

<style scoped>
.chart {
  position: relative;
  width: 100%;
  touch-action: pan-y;
}

svg {
  overflow: visible;
  cursor: crosshair;
}

svg:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 4px;
  border-radius: 8px;
}

.grid line {
  stroke: rgba(170, 200, 255, 0.08);
  stroke-width: 1;
}

.grid text,
.now text {
  fill: var(--text-faint);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.line {
  fill: none;
  stroke: var(--sea);
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.now line {
  stroke: var(--text-muted);
  stroke-width: 1.5;
  stroke-dasharray: 6 4;
}

.now text { fill: var(--text-muted); font-weight: 600; }

.extreme circle,
.cursor circle {
  fill: var(--sea);
  stroke: var(--surface-solid);
  stroke-width: 2;
}

.extreme text {
  fill: var(--text-muted);
  font-size: 11px;
  font-weight: 500;
}

.cursor line {
  stroke: var(--text-muted);
  stroke-width: 1;
}

.tooltip {
  position: absolute;
  top: 8px;
  display: flex;
  flex-direction: column;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(13, 22, 38, 0.92);
  border: 1px solid var(--border-strong);
  pointer-events: none;
  white-space: nowrap;
  box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.6);
}

.tt-time { font-size: 12px; color: var(--text-muted); }
.tt-value { font-family: var(--font-display); font-weight: 600; font-size: 16px; }
</style>
