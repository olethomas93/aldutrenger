<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { Navigation, TriangleAlert } from "lucide-vue-next";
import type { WaveForecast, WaveStep } from "@/api/barentswatch";
import { formatHour, relativeDay, windDirection } from "@/utils/format";

const props = defineProps<{ data: WaveForecast }>();

const m = (v: number) => `${v.toFixed(1).replace(".", ",")} m`;

// ---------- Chart: significant wave height over time (one series) ----------
const el = ref<HTMLDivElement>();
const width = ref(600);
const H = 170;
const PAD = { top: 14, right: 12, bottom: 26, left: 34 };
let ro: ResizeObserver | undefined;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = e.contentRect.width));
  if (el.value) ro.observe(el.value);
});
onUnmounted(() => ro?.disconnect());

const steps = computed(() => props.data.steps);
const t0 = computed(() => steps.value[0].time.getTime());
const t1 = computed(() => steps.value.at(-1)!.time.getTime());
const maxY = computed(() => Math.max(1, Math.ceil(Math.max(...steps.value.map((s) => s.hs)) + 0.5)));
const x = (t: number) => PAD.left + ((t - t0.value) / (t1.value - t0.value || 1)) * (width.value - PAD.left - PAD.right);
const y = (v: number) => PAD.top + (1 - v / maxY.value) * (H - PAD.top - PAD.bottom);

const linePath = computed(() =>
  steps.value.map((s, i) => `${i ? "L" : "M"}${x(s.time.getTime()).toFixed(1)},${y(s.hs).toFixed(1)}`).join(""),
);
const areaPath = computed(() => `${linePath.value}L${x(t1.value)},${H - PAD.bottom}L${x(t0.value)},${H - PAD.bottom}Z`);
const yTicks = computed(() => {
  const step = maxY.value > 4 ? 2 : 1;
  const out: number[] = [];
  for (let v = 0; v <= maxY.value; v += step) out.push(v);
  return out;
});
// One label per day; drop the first if the next day starts too close to it.
const dayTicks = computed(() => {
  const ticks = steps.value.filter((s) => s.time.getHours() < 3 || s === steps.value[0]);
  return ticks.length > 1 && x(ticks[1].time.getTime()) - x(ticks[0].time.getTime()) < 64 ? ticks.slice(1) : ticks;
});
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
/** "kl. 22–01" within a night, otherwise the end day too. */
const period = (from: Date, to: Date) =>
  sameDay(from, new Date(to.getTime() - 1)) || to.getTime() - from.getTime() <= 6 * 3600_000
    ? `${relativeDay(from)} kl. ${formatHour(from)}–${formatHour(to)}`
    : `${relativeDay(from)} kl. ${formatHour(from)} – ${relativeDay(to).toLowerCase()} kl. ${formatHour(to)}`;
const nowX = computed(() => x(Date.now()));

const active = ref<WaveStep | null>(null);
function onPointer(ev: PointerEvent) {
  const r = (ev.currentTarget as SVGElement).getBoundingClientRect();
  const px = ev.clientX - r.left;
  active.value = steps.value.reduce((best, s) =>
    Math.abs(x(s.time.getTime()) - px) < Math.abs(x(best.time.getTime()) - px) ? s : best,
  );
}
function onKey(ev: KeyboardEvent) {
  if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
  ev.preventDefault();
  const i = active.value ? steps.value.indexOf(active.value) : steps.value.indexOf(props.data.now);
  const n = Math.min(steps.value.length - 1, Math.max(0, i + (ev.key === "ArrowRight" ? 1 : -1)));
  active.value = steps.value[n];
}
</script>

<template>
  <section class="card waves">
    <header class="head">
      <h2 class="section-title">Bølgevarsel</h2>
      <span class="faint small">BarentsWatch · målepunkt {{ data.distanceKm.toFixed(0) }} km unna</span>
    </header>

    <div v-if="data.crossSea.length" class="xsea" role="note">
      <TriangleAlert :size="18" class="xsea-icon" aria-hidden="true" />
      <div>
        <p class="xsea-title">Krysssjø varslet</p>
        <p class="xsea-text">
          <template v-for="(p, i) in data.crossSea.slice(0, 3)" :key="i">
            <span>
              {{ period(p.from, p.to) }}
              <span class="muted">(opptil {{ m(p.maxHs) }})</span></span
            ><span v-if="i < Math.min(data.crossSea.length, 3) - 1">, </span>
          </template>
        </p>
        <p class="xsea-help faint">Bølger fra flere retninger gir krapp og uforutsigbar sjø. Vurder å vente.</p>
      </div>
    </div>

    <dl class="stats">
      <div class="lead">
        <dt>Bølgehøyde</dt>
        <dd class="num big">{{ m(data.now.hs) }}</dd>
      </div>
      <div><dt>Maks bølge</dt><dd class="num">{{ m(data.now.hmax) }}</dd></div>
      <div><dt>Periode</dt><dd class="num">{{ data.now.period.toFixed(0) }} s</dd></div>
      <div>
        <dt>Fra</dt>
        <dd class="num dir">
          <Navigation :size="14" :style="{ transform: `rotate(${data.now.dir + 180}deg)` }" />
          {{ windDirection(data.now.dir) }}
        </dd>
      </div>
    </dl>

    <div ref="el" class="chart">
      <svg
        :width="width"
        :height="H"
        role="img"
        aria-label="Signifikant bølgehøyde de neste døgnene. Bruk piltastene for å lese av verdier."
        tabindex="0"
        @pointermove="onPointer"
        @pointerleave="active = null"
        @keydown="onKey"
        @blur="active = null"
      >
        <defs>
          <linearGradient id="wave-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--sea)" stop-opacity="0.22" />
            <stop offset="1" stop-color="var(--sea)" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <g class="grid">
          <g v-for="v in yTicks" :key="v">
            <line :x1="PAD.left" :x2="width - PAD.right" :y1="y(v)" :y2="y(v)" />
            <text :x="PAD.left - 8" :y="y(v)" text-anchor="end" dominant-baseline="middle">{{ v }} m</text>
          </g>
          <text v-for="s in dayTicks" :key="s.time.getTime()" :x="x(s.time.getTime())" :y="H - 6">
            {{ relativeDay(s.time) }}
          </text>
        </g>
        <path :d="areaPath" fill="url(#wave-fill)" />
        <path :d="linePath" class="line" />
        <g v-if="nowX >= PAD.left" class="now">
          <line :x1="nowX" :x2="nowX" :y1="PAD.top" :y2="H - PAD.bottom" />
        </g>
        <g v-if="active">
          <line class="cursor" :x1="x(active.time.getTime())" :x2="x(active.time.getTime())" :y1="PAD.top" :y2="H - PAD.bottom" />
          <circle class="dot" :cx="x(active.time.getTime())" :cy="y(active.hs)" r="5" />
        </g>
      </svg>
      <div
        v-if="active"
        class="tooltip"
        :style="{
          left: `${x(active.time.getTime())}px`,
          transform: x(active.time.getTime()) > width - 150 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
        }"
      >
        <span class="muted">{{ relativeDay(active.time) }} kl. {{ formatHour(active.time) }}</span>
        <strong>{{ m(active.hs) }}</strong>
        <span class="faint">maks {{ m(active.hmax) }} · {{ active.period.toFixed(0) }} s · fra {{ windDirection(active.dir) }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.xsea {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  margin: 12px 0 4px;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(251, 146, 60, 0.1);
  border: 1px solid rgba(251, 146, 60, 0.35);
}

.xsea-icon { color: #fb923c; margin-top: 1px; }
.xsea-title { margin: 0; font-weight: 600; }
.xsea-text { margin: 2px 0 0; font-size: 14px; }
.xsea-help { margin: 6px 0 0; font-size: 12px; }

.waves { display: flex; flex-direction: column; gap: 14px; }
.head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.head .section-title { padding: 0; }
.small { font-size: 12px; }

.stats {
  display: grid;
  grid-template-columns: 1.3fr repeat(3, 1fr);
  gap: 10px;
  margin: 0;
}

.stats > div {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.lead {
  background: radial-gradient(120% 100% at 0% 100%, rgba(79, 195, 247, 0.18), transparent 60%), var(--surface) !important;
}

dt { font-size: 12px; color: var(--text-muted); }
dd { margin: 2px 0 0; font-size: 18px; }
dd.big { font-size: 28px; line-height: 1.1; }
.dir { display: flex; align-items: center; gap: 4px; }
.dir svg { color: var(--sea); }

@media (max-width: 520px) {
  .stats { grid-template-columns: repeat(3, 1fr); }
  .lead { grid-column: 1 / -1; }
}

.chart { position: relative; width: 100%; touch-action: pan-y; }
svg { overflow: visible; cursor: crosshair; }
svg:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; border-radius: 8px; }
.grid line { stroke: rgba(170, 200, 255, 0.08); }
.grid text { fill: var(--text-faint); font-size: 11px; }
.line { fill: none; stroke: var(--sea); stroke-width: 2; stroke-linejoin: round; }
.now line { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 6 4; }
.cursor { stroke: var(--text-muted); }
.dot { fill: var(--sea); stroke: var(--surface-solid); stroke-width: 2; }

.tooltip {
  position: absolute;
  top: 0;
  display: flex;
  flex-direction: column;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(13, 22, 38, 0.95);
  border: 1px solid var(--border-strong);
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
}

.tooltip strong { font-family: var(--font-display); font-size: 16px; }
</style>
