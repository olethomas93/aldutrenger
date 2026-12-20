<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from "vue";
import { ArrowUp, ArrowDown } from "lucide-vue-next";
import { AREAS, fetchReservoirs, type ReservoirData, type WeekPoint } from "@/api/reservoir";
import { errorMessage } from "@/utils/format";
import StateBlock from "@/components/StateBlock.vue";

const COLOR_NOW = "#0fb5a3";
const COLOR_LAST = "#8b8ff5";

const store = shallowRef<ReservoirData | null>(null);
const error = ref<string | null>(null);
const loading = ref(true);
const areaKey = ref("NO0");

let cache: Promise<ReservoirData> | null = null;
async function load() {
  loading.value = true;
  error.value = null;
  try {
    cache ??= fetchReservoirs();
    store.value = await cache;
  } catch (e) {
    cache = null;
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const s = computed(() => store.value?.series(areaKey.value) ?? null);
const pct = (v: number) => `${(v * 100).toFixed(1).replace(".", ",")} %`;
const pp = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1).replace(".", ",")}`;

const medianNow = computed(() => s.value?.normal.find((n) => n.week === s.value?.latest.week)?.median ?? null);

// ---------- Chart ----------
const el = ref<HTMLDivElement>();
const width = ref(640);
const HEIGHT = 260;
const PAD = { top: 16, right: 56, bottom: 28, left: 40 };
let ro: ResizeObserver | undefined;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = e.contentRect.width));
  if (el.value) ro.observe(el.value);
});
onUnmounted(() => ro?.disconnect());

const x = (week: number) => PAD.left + ((week - 1) / 52) * (width.value - PAD.left - PAD.right);
const y = (v: number) => PAD.top + (1 - v) * (HEIGHT - PAD.top - PAD.bottom);

const line = (pts: WeekPoint[]) =>
  pts.map((p, i) => `${i ? "L" : "M"}${x(p.week).toFixed(1)},${y(p.fill).toFixed(1)}`).join("");

const band = computed(() => {
  const n = s.value?.normal ?? [];
  if (!n.length) return "";
  const top = n.map((p, i) => `${i ? "L" : "M"}${x(p.week).toFixed(1)},${y(p.max).toFixed(1)}`).join("");
  const bottom = [...n].reverse().map((p) => `L${x(p.week).toFixed(1)},${y(p.min).toFixed(1)}`).join("");
  return `${top}${bottom}Z`;
});
const median = computed(() => line((s.value?.normal ?? []).map((n) => ({ week: n.week, fill: n.median }))));

const monthTicks = [
  { week: 1, label: "jan" },
  { week: 9, label: "mar" },
  { week: 18, label: "mai" },
  { week: 27, label: "jul" },
  { week: 35, label: "sep" },
  { week: 44, label: "nov" },
];

// Hover crosshair snaps to a week and reads every series there.
const hoverWeek = ref<number | null>(null);
function onPointer(ev: PointerEvent) {
  const r = (ev.currentTarget as SVGElement).getBoundingClientRect();
  const w = Math.round(((ev.clientX - r.left - PAD.left) / (width.value - PAD.left - PAD.right)) * 52) + 1;
  hoverWeek.value = Math.min(53, Math.max(1, w));
}
function onKey(ev: KeyboardEvent) {
  if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
  ev.preventDefault();
  const w = (hoverWeek.value ?? s.value?.latest.week ?? 1) + (ev.key === "ArrowRight" ? 1 : -1);
  hoverWeek.value = Math.min(53, Math.max(1, w));
}
const readout = computed(() => {
  const w = hoverWeek.value;
  if (w === null || !s.value) return null;
  return {
    week: w,
    now: s.value.thisYear.points.find((p) => p.week === w)?.fill,
    last: s.value.lastYear.points.find((p) => p.week === w)?.fill,
    normal: s.value.normal.find((n) => n.week === w),
  };
});

const endLabel = (pts: WeekPoint[]) => pts.at(-1);
</script>

<template>
  <div class="page">
    <header class="page-title rise">
      <span class="eyebrow">Vannmagasin</span>
      <h1>Fyllingsgrad</h1>
      <p>Ukentlig statistikk fra NVE</p>
    </header>

    <div class="segmented rise" style="--i: 1" role="group" aria-label="Velg område">
      <button v-for="a in AREAS" :key="a.key" :aria-pressed="areaKey === a.key" @click="areaKey = a.key">
        {{ a.name }}
      </button>
    </div>

    <StateBlock v-if="!s" :loading="loading" :error="error" :height="360" @retry="load" />

    <template v-else>
      <div class="stats rise" style="--i: 2">
        <div class="card stat hero">
          <p class="muted small">Uke {{ s.latest.week }} · {{ s.area.description }}</p>
          <p class="num big">{{ pct(s.latest.fill) }}</p>
          <p class="delta" :class="s.latest.change >= 0 ? 'up' : 'down'">
            <component :is="s.latest.change >= 0 ? ArrowUp : ArrowDown" :size="14" />
            {{ pp(s.latest.change) }} prosentpoeng siste uke
          </p>
        </div>
        <div v-if="medianNow !== null" class="card stat">
          <p class="muted small">Mot median</p>
          <p class="num mid">{{ pp(s.latest.fill - medianNow) }} <small>pp</small></p>
          <p class="faint small">Median denne uka: {{ pct(medianNow) }}</p>
        </div>
        <div class="card stat">
          <p class="muted small">Energi lagret</p>
          <p class="num mid">{{ s.latest.fillTWh.toFixed(1).replace(".", ",") }} <small>TWh</small></p>
          <p class="faint small">av {{ s.latest.capacityTWh.toFixed(1).replace(".", ",") }} TWh kapasitet</p>
        </div>
      </div>

      <section class="card chart-card rise" style="--i: 3">
        <div class="chart-head">
          <h2 class="section-title">Gjennom året</h2>
          <ul class="legend">
            <li><span class="key line" :style="{ background: COLOR_NOW }" /> {{ s.thisYear.year }}</li>
            <li><span class="key line" :style="{ background: COLOR_LAST }" /> {{ s.lastYear.year }}</li>
            <li><span class="key dashed" /> Median</li>
            <li><span class="key band" /> Min–maks</li>
          </ul>
        </div>

        <div ref="el" class="chart">
          <svg
            :width="width"
            :height="HEIGHT"
            role="img"
            :aria-label="`Fyllingsgrad ${s.area.name} per uke. Bruk piltastene for å lese av verdier.`"
            tabindex="0"
            @pointermove="onPointer"
            @pointerleave="hoverWeek = null"
            @keydown="onKey"
            @blur="hoverWeek = null"
          >
            <g class="grid">
              <g v-for="v in [0, 0.25, 0.5, 0.75, 1]" :key="v">
                <line :x1="PAD.left" :x2="width - PAD.right" :y1="y(v)" :y2="y(v)" />
                <text :x="PAD.left - 8" :y="y(v)" text-anchor="end" dominant-baseline="middle">{{ v * 100 }}</text>
              </g>
              <text v-for="t in monthTicks" :key="t.week" :x="x(t.week)" :y="HEIGHT - 8">{{ t.label }}</text>
            </g>

            <path :d="band" class="band" />
            <path :d="median" class="median" />
            <path :d="line(s.lastYear.points)" class="series" :stroke="COLOR_LAST" />
            <path :d="line(s.thisYear.points)" class="series" :stroke="COLOR_NOW" />

            <g v-for="(ser, i) in [s.lastYear, s.thisYear]" :key="ser.year">
              <template v-if="endLabel(ser.points)">
                <circle
                  :cx="x(endLabel(ser.points)!.week)"
                  :cy="y(endLabel(ser.points)!.fill)"
                  r="4"
                  :fill="i ? COLOR_NOW : COLOR_LAST"
                  class="dot"
                />
                <text
                  v-if="i === 1 || endLabel(ser.points)!.week > 48"
                  :x="Math.min(x(endLabel(ser.points)!.week) + 8, width - PAD.right + 8)"
                  :y="y(endLabel(ser.points)!.fill) + (i === 1 ? -8 : 14)"
                  class="end-label"
                >
                  {{ ser.year }}
                </text>
              </template>
            </g>

            <g v-if="readout">
              <line class="cursor" :x1="x(readout.week)" :x2="x(readout.week)" :y1="PAD.top" :y2="HEIGHT - PAD.bottom" />
            </g>
          </svg>

          <div
            v-if="readout"
            class="tooltip"
            :style="{ left: `${x(readout.week)}px`, transform: x(readout.week) > width - 170 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }"
          >
            <strong>Uke {{ readout.week }}</strong>
            <span v-if="readout.now !== undefined"><i :style="{ background: COLOR_NOW }" />{{ s.thisYear.year }}: {{ pct(readout.now) }}</span>
            <span v-if="readout.last !== undefined"><i :style="{ background: COLOR_LAST }" />{{ s.lastYear.year }}: {{ pct(readout.last) }}</span>
            <span v-if="readout.normal" class="muted">Median: {{ pct(readout.normal.median) }}</span>
            <span v-if="readout.normal" class="faint">{{ pct(readout.normal.min) }} – {{ pct(readout.normal.max) }}</span>
          </div>
        </div>
      </section>

      <p class="faint note">
        Neste oppdatering {{ s.latest.nextPublish.toLocaleDateString("nb-NO", { weekday: "long", day: "numeric", month: "long" }) }}.
        Min, maks og median er for samme uke i årene NVE har statistikk for.
      </p>
    </template>
  </div>
</template>

<style scoped>
.stats {
  display: grid;
  gap: 12px;
  grid-template-columns: 1.4fr 1fr 1fr;
}

@media (max-width: 640px) {
  .stats { grid-template-columns: 1fr 1fr; }
  .hero { grid-column: 1 / -1; }
}

.stat { padding: 16px; display: flex; flex-direction: column; gap: 2px; }
.hero {
  background:
    radial-gradient(120% 100% at 0% 100%, rgba(15, 181, 163, 0.2), transparent 60%),
    linear-gradient(180deg, var(--surface-strong), var(--surface));
}
.small { font-size: 12px; }
.big { font-size: clamp(40px, 10vw, 56px); line-height: 1.05; font-weight: 500; }
.mid { font-size: 26px; line-height: 1.2; }
.mid small { font-size: 0.5em; color: var(--text-muted); }

.delta { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: var(--text-muted); }
.delta svg { color: var(--text); }

.chart-card { padding: 18px 14px 12px; }

.chart-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 16px;
  padding: 0 4px 8px;
}

.chart-head .section-title { padding: 0; }

.legend {
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 0;
  padding: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.legend li { display: inline-flex; align-items: center; gap: 6px; }
.key { display: inline-block; }
.key.line { width: 14px; height: 3px; border-radius: 2px; }
.key.dashed { width: 14px; height: 0; border-top: 1.5px dashed var(--text-muted); }
.key.band { width: 12px; height: 10px; border-radius: 3px; background: rgba(148, 163, 184, 0.22); }

.chart { position: relative; width: 100%; touch-action: pan-y; }
svg { overflow: visible; cursor: crosshair; }
svg:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; border-radius: 8px; }

.grid line { stroke: rgba(170, 200, 255, 0.08); }
.grid text { fill: var(--text-faint); font-size: 11px; font-variant-numeric: tabular-nums; }

.band { fill: rgba(148, 163, 184, 0.14); }
.median { fill: none; stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 6 4; }
.series { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.dot { stroke: var(--surface-solid); stroke-width: 2; }
.end-label { fill: var(--text); font-size: 12px; font-weight: 600; }
.cursor { stroke: var(--text-muted); stroke-width: 1; }

.tooltip {
  position: absolute;
  top: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(13, 22, 38, 0.95);
  border: 1px solid var(--border-strong);
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
}

.tooltip span { display: inline-flex; align-items: center; gap: 6px; }
.tooltip i { width: 10px; height: 3px; border-radius: 2px; display: inline-block; }

.note { font-size: 12px; padding: 0 4px; }
</style>
