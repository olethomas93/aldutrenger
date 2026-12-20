<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { ArrowRight, Clock, Droplets, Globe, Thermometer, Wind, Zap } from "lucide-vue-next";
import {
  PRICE_AREAS,
  fetchEnergy,
  guessPriceArea,
  storeArea,
  storeVat,
  storedArea,
  storedVat,
  toOre,
  type AreaKey,
  type EnergyOverview,
  type PricePoint,
} from "@/api/energy";
import { useLocation } from "@/composables/useLocation";
import { errorMessage, formatHour, relativeDay } from "@/utils/format";
import StateBlock from "@/components/StateBlock.vue";

const { coords, locate } = useLocation();

const area = ref<AreaKey | null>(storedArea());
const vat = ref(storedVat());
const data = shallowRef<EnergyOverview | null>(null);
const error = ref<string | null>(null);
const loading = ref(true);
const now = ref(Date.now());

async function load() {
  loading.value = true;
  error.value = null;
  try {
    if (!area.value) area.value = await guessPriceArea(coords.value ?? (await locate()));
    data.value = await fetchEnergy(area.value);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

let timer: number | undefined;
onMounted(() => {
  load();
  // Keep "now" current; reload quietly every 15 min to pick up tomorrow's prices.
  timer = window.setInterval(() => {
    now.value = Date.now();
    if (now.value % (15 * 60_000) < 60_000) load();
  }, 60_000);
});
onUnmounted(() => clearInterval(timer));

function chooseArea(a: AreaKey) {
  if (a === area.value) return;
  area.value = a;
  storeArea(a);
  data.value = null;
  load();
}
watch(vat, storeVat);

const areaName = (k: AreaKey) => PRICE_AREAS.find((a) => a.key === k)?.name ?? k;
const ore = (nok: number) => toOre(nok, data.value?.area ?? "NO1", vat.value);
const fmt = (v: number, d = 0) => v.toFixed(d).replace(".", ",").replace("-", "−");
const n = (v: number) => Math.round(v).toLocaleString("nb-NO");
const mw = (v: number) => `${Math.round(v).toLocaleString("nb-NO")} MW`;
const pct = (v: number) => `${fmt(v * 100, 1)} %`;

// ---------- Hourly prices (15-minute prices are averaged per hour) ----------
interface Hour { start: Date; end: Date; ore: number; day: "today" | "tomorrow" }

function hourly(points: PricePoint[], day: Hour["day"]): Hour[] {
  const byHour = new Map<number, number[]>();
  for (const p of points) {
    const h = new Date(p.start);
    h.setMinutes(0, 0, 0);
    const list = byHour.get(h.getTime()) ?? [];
    list.push(ore(p.nok));
    byHour.set(h.getTime(), list);
  }
  return [...byHour].map(([t, v]) => ({
    start: new Date(t),
    end: new Date(t + 3600_000),
    ore: v.reduce((a, b) => a + b, 0) / v.length,
    day,
  }));
}

const hours = computed<Hour[]>(() => {
  if (!data.value) return [];
  return [...hourly(data.value.today, "today"), ...(data.value.tomorrow ? hourly(data.value.tomorrow, "tomorrow") : [])];
});
const today = computed(() => hours.value.filter((h) => h.day === "today"));
const tomorrow = computed(() => hours.value.filter((h) => h.day === "tomorrow"));
const avgOf = (hs: Hour[]) => hs.reduce((a, h) => a + h.ore, 0) / Math.max(hs.length, 1);

const current = computed(() => hours.value.find((h) => h.start.getTime() <= now.value && now.value < h.end.getTime()) ?? null);
const todayAvg = computed(() => avgOf(today.value));
const tomorrowAvg = computed(() => (tomorrow.value.length ? avgOf(tomorrow.value) : null));
const lowest = computed(() => today.value.reduce((a, b) => (b.ore < a.ore ? b : a), today.value[0]));
const highest = computed(() => today.value.reduce((a, b) => (b.ore > a.ore ? b : a), today.value[0]));
const vsAvg = computed(() => (current.value ? (current.value.ore - todayAvg.value) / todayAvg.value : 0));

/** Cheapest three hours in a row from now on. */
const cheapest = computed(() => {
  const ahead = hours.value.filter((h) => h.end.getTime() > now.value);
  let best: { from: Date; to: Date; avg: number } | null = null;
  for (let i = 0; i + 3 <= ahead.length; i++) {
    const w = ahead.slice(i, i + 3);
    if (w[2].start.getTime() - w[0].start.getTime() !== 2 * 3600_000) continue;
    const a = avgOf(w);
    if (!best || a < best.avg) best = { from: w[0].start, to: w[2].end, avg: a };
  }
  return best;
});

// ---------- Price chart: one bar per hour ----------
const el = ref<HTMLDivElement>();
const width = ref(640);
const H = 220;
const PAD = { top: 14, right: 8, bottom: 26, left: 36 };
let ro: ResizeObserver | undefined;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = e.contentRect.width));
  watch(el, (n) => n && ro!.observe(n), { immediate: true });
});
onUnmounted(() => ro?.disconnect());

/** Round tick step so four gridlines land on readable numbers. */
const tickStep = computed(() => {
  const raw = Math.max(10, ...hours.value.map((h) => h.ore)) / 4;
  return [5, 10, 20, 25, 50, 100, 200, 250, 500].find((s) => s >= raw) ?? 1000;
});
const maxY = computed(() => Math.ceil(Math.max(10, ...hours.value.map((h) => h.ore)) / tickStep.value) * tickStep.value);
const minY = computed(() => Math.min(0, ...hours.value.map((h) => h.ore)));
const plotW = computed(() => width.value - PAD.left - PAD.right);
const slot = computed(() => plotW.value / Math.max(hours.value.length, 1));
const bx = (i: number) => PAD.left + i * slot.value;
const y = (v: number) => PAD.top + ((maxY.value - v) / (maxY.value - minY.value)) * (H - PAD.top - PAD.bottom);
const yTicks = computed(() => {
  const out: number[] = [];
  for (let v = 0; v <= maxY.value + 0.001; v += tickStep.value) out.push(v);
  return out;
});
const dayStart = computed(() => hours.value.findIndex((h) => h.day === "tomorrow"));

const active = ref<number | null>(null);
const activeHour = computed(() => (active.value !== null ? hours.value[active.value] : current.value));
function onPointer(ev: PointerEvent) {
  const r = (ev.currentTarget as SVGElement).getBoundingClientRect();
  const i = Math.floor((ev.clientX - r.left - PAD.left) / slot.value);
  active.value = i >= 0 && i < hours.value.length ? i : null;
}
function onKey(ev: KeyboardEvent) {
  if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
  ev.preventDefault();
  const start = active.value ?? Math.max(0, hours.value.indexOf(current.value!));
  active.value = Math.min(hours.value.length - 1, Math.max(0, start + (ev.key === "ArrowRight" ? 1 : -1)));
}
const isNow = (h: Hour) => h === current.value;
const isPast = (h: Hour) => h.end.getTime() <= now.value;

// ---------- Area comparison ----------
const comparison = computed(() => {
  if (!data.value) return [];
  const rows = data.value.areaAverages.map((a) => ({ key: a.key as string, label: `${a.key} ${areaName(a.key)}`, ore: ore(a.avg), own: a.key === data.value!.area }));
  if (data.value.germany) rows.push({ key: "DE", label: "Tyskland", ore: data.value.germany.avgNok * 100 * (vat.value && data.value.area !== "NO4" ? 1.25 : 1), own: false });
  return rows;
});
const compMax = computed(() => Math.max(1, ...comparison.value.map((r) => r.ore)));

// ---------- Production mix (Norway) ----------
const MIX = [
  { key: "hydro", label: "Vannkraft", color: "#4f8ff7" },
  { key: "wind", label: "Vindkraft", color: "#0fb5a3" },
  { key: "thermal", label: "Termisk", color: "#d98a0b" },
  { key: "other", label: "Annet", color: "#a970e8" },
] as const;
const norway = computed(() => data.value?.balance?.countries.find((c) => c.code === "NO") ?? null);
const mixParts = computed(() => {
  const n = norway.value;
  if (!n) return [];
  const total = MIX.reduce((a, m) => a + n.mix[m.key], 0) || 1;
  return MIX.map((m) => ({ ...m, mw: n.mix[m.key], share: n.mix[m.key] / total })).filter((p) => p.mw > 0);
});

// ---------- Weather in the area ----------
const weekday = (d: Date) => d.toLocaleDateString("nb-NO", { weekday: "short" }).replace(".", "");
const weatherSummary = computed(() => {
  const w = data.value?.weather;
  if (!w?.length) return null;
  const a = (k: "temp" | "precip" | "wind") => w.reduce((s, d) => s + d[k], 0) / w.length;
  return { temp: a("temp"), precip: w.reduce((s, d) => s + d.precip, 0), wind: a("wind") };
});
</script>

<template>
  <div class="page">
    <header class="page-title rise">
      <span class="eyebrow">Energi</span>
      <h1>Strømpris</h1>
      <p>Spotpris{{ data ? ` i ${data.area} ${areaName(data.area)}` : "" }} og det som påvirker den</p>
    </header>

    <div class="controls rise" style="--i: 1">
      <div class="segmented" role="group" aria-label="Velg prisområde">
        <button v-for="a in PRICE_AREAS" :key="a.key" :aria-pressed="area === a.key" @click="chooseArea(a.key)">
          {{ a.key }}
        </button>
      </div>
      <div class="segmented vat" role="group" aria-label="Merverdiavgift">
        <button :aria-pressed="vat" @click="vat = true">Med mva</button>
        <button :aria-pressed="!vat" @click="vat = false">Uten</button>
      </div>
    </div>

    <StateBlock v-if="!data" :loading="loading" :error="error" :height="420" @retry="load" />

    <template v-else>
      <!-- Price now -->
      <div class="stats rise" style="--i: 2">
        <div class="card stat hero">
          <p class="muted small"><Zap :size="14" /> Nå, kl. {{ current ? formatHour(current.start) : "–" }}</p>
          <p class="big num">{{ current ? fmt(current.ore) : "–" }}<span class="unit"> øre/kWh</span></p>
          <p v-if="current" class="small" :class="vsAvg <= 0 ? 'good' : 'bad'">
            {{ fmt(Math.abs(vsAvg) * 100) }} % {{ vsAvg <= 0 ? "under" : "over" }} snittet i dag
          </p>
        </div>
        <div class="card stat">
          <p class="muted small">Snitt i dag</p>
          <p class="mid num">{{ fmt(todayAvg) }}</p>
          <p class="faint small">øre/kWh</p>
        </div>
        <div class="card stat">
          <p class="muted small">Lavest / høyest</p>
          <p class="mid num">{{ fmt(lowest.ore) }} / {{ fmt(highest.ore) }}</p>
          <p class="faint small">kl. {{ formatHour(lowest.start) }} / kl. {{ formatHour(highest.start) }}</p>
        </div>
        <div class="card stat">
          <p class="muted small">Snitt i morgen</p>
          <template v-if="tomorrowAvg !== null">
            <p class="mid num">{{ fmt(tomorrowAvg) }}</p>
            <p class="small" :class="tomorrowAvg <= todayAvg ? 'good' : 'bad'">
              {{ tomorrowAvg <= todayAvg ? "Billigere" : "Dyrere" }} enn i dag
            </p>
          </template>
          <p v-else class="faint small tomorrow-wait">Publiseres rundt kl. 13</p>
        </div>
      </div>

      <!-- Chart -->
      <section class="card chart-card rise" style="--i: 3">
        <header class="chart-head">
          <h2 class="section-title">Pris time for time</h2>
          <p v-if="activeHour" class="readout" aria-live="polite">
            <span class="muted">{{ relativeDay(activeHour.start) }} kl. {{ formatHour(activeHour.start) }}–{{ formatHour(activeHour.end) }}</span>
            <strong class="num">{{ fmt(activeHour.ore, 1) }} øre</strong>
          </p>
        </header>
        <div ref="el" class="chart">
          <svg
            :width="width"
            :height="H"
            role="img"
            tabindex="0"
            :aria-label="`Strømpris per time. Snitt i dag ${fmt(todayAvg)} øre per kWh. Bruk piltastene for å lese av timene.`"
            @pointermove="onPointer"
            @pointerleave="active = null"
            @keydown="onKey"
            @blur="active = null"
          >
            <g class="grid">
              <g v-for="t in yTicks" :key="t">
                <line :x1="PAD.left" :x2="width - PAD.right" :y1="y(t)" :y2="y(t)" />
                <text :x="PAD.left - 6" :y="y(t) + 4" text-anchor="end">{{ fmt(t) }}</text>
              </g>
            </g>
            <line v-if="dayStart > 0" class="day-split" :x1="bx(dayStart)" :x2="bx(dayStart)" :y1="PAD.top - 6" :y2="H - PAD.bottom" />
            <rect
              v-for="(h, i) in hours"
              :key="h.start.getTime()"
              class="bar"
              :class="{ now: isNow(h), past: isPast(h), on: active === i }"
              :x="bx(i) + 1"
              :y="Math.min(y(h.ore), y(0))"
              :width="Math.max(1, slot - 2)"
              :height="Math.max(1.5, Math.abs(y(0) - y(h.ore)))"
              :rx="Math.max(0, Math.min(3, (slot - 2) / 2))"
            />
            <!-- Daily averages -->
            <line class="avg" :x1="bx(0)" :x2="bx(today.length)" :y1="y(todayAvg)" :y2="y(todayAvg)" />
            <line v-if="tomorrowAvg !== null" class="avg" :x1="bx(dayStart)" :x2="bx(hours.length)" :y1="y(tomorrowAvg)" :y2="y(tomorrowAvg)" />
            <g class="axis">
              <template v-for="(h, i) in hours" :key="`t${i}`">
                <text v-if="h.start.getHours() % 6 === 0" :x="bx(i) + slot / 2" :y="H - 8" text-anchor="middle">
                  {{ h.start.getHours() === 0 ? (h.day === "today" ? "I dag" : "I morgen") : formatHour(h.start) }}
                </text>
              </template>
            </g>
          </svg>
        </div>
        <p class="chart-note faint">Stiplet linje = dagens snitt. Prisene er spotpris {{ vat && data.area !== "NO4" ? "med 25 % mva" : "uten mva" }}, uten nettleie og påslag.</p>
      </section>

      <div v-if="cheapest" class="card tip rise" style="--i: 4">
        <Clock :size="20" class="tip-icon" />
        <div>
          <p class="tip-title">Billigste tre timer framover</p>
          <p class="muted">
            {{ relativeDay(cheapest.from) }} kl. {{ formatHour(cheapest.from) }}–{{ formatHour(cheapest.to) }}, snitt
            <strong class="num">{{ fmt(cheapest.avg) }} øre/kWh</strong>. Lurt tidspunkt for vaskemaskin og lading av elbil.
          </p>
        </div>
      </div>

      <!-- Factors -->
      <h2 class="section-title rise" style="--i: 5">Hva påvirker prisen nå</h2>
      <div class="factors rise" style="--i: 5">
        <RouterLink v-if="data.reservoir" to="/reservoir" class="card card--interactive factor">
          <p class="factor-head"><Droplets :size="16" /> Vannmagasin i {{ data.area }}</p>
          <p class="mid num">{{ pct(data.reservoir.fill) }}</p>
          <p class="small" :class="data.reservoir.change >= 0 ? 'good' : 'muted'">
            {{ data.reservoir.change >= 0 ? "+" : "−" }}{{ fmt(Math.abs(data.reservoir.change) * 100, 1) }} prosentpoeng siste uke (uke {{ data.reservoir.week }})
          </p>
          <p class="explain faint">Mindre vann i magasinene gjør at kraftprodusentene priser vannet høyere. Fulle magasiner gir som regel lavere priser.</p>
          <span class="go">Se historikk <ArrowRight :size="14" /></span>
        </RouterLink>

        <div v-if="data.germany" class="card factor">
          <p class="factor-head"><Globe :size="16" /> Tyskland i dag</p>
          <p class="mid num">{{ fmt(comparison.find((r) => r.key === "DE")!.ore) }} <span class="unit">øre/kWh</span></p>
          <p class="small muted">mot {{ fmt(todayAvg) }} øre i {{ data.area }}</p>
          <p class="explain faint">Kablene til Europa kobler prisene sammen. Høye priser på kontinentet trekker opp prisen i Sør-Norge når kablene går fulle mot utlandet.</p>
        </div>

        <div v-if="norway" class="card factor">
          <p class="factor-head"><Zap :size="16" /> Kraftbalansen i Norge nå</p>
          <p class="mid num">{{ norway.netExchange <= 0 ? "Eksport" : "Import" }} {{ mw(Math.abs(norway.netExchange)) }}</p>
          <p class="small muted">Produksjon {{ mw(norway.production) }} · forbruk {{ mw(norway.consumption) }}</p>
          <div class="mix" role="img" :aria-label="mixParts.map((p) => `${p.label} ${Math.round(p.share * 100)} %`).join(', ')">
            <span v-for="p in mixParts" :key="p.key" :style="{ flexGrow: p.share, background: p.color }" />
          </div>
          <ul class="legend">
            <li v-for="p in mixParts" :key="p.key">
              <span class="sw" :style="{ background: p.color }" />{{ p.label }}
              <span class="num muted">{{ Math.round(p.share * 100) }} %</span>
            </li>
          </ul>
        </div>

        <div v-if="data.weather && weatherSummary" class="card factor weather">
          <p class="factor-head"><Thermometer :size="16" /> Været i {{ data.area }} neste 7 dager</p>
          <table class="wx">
            <thead>
              <tr><th scope="col"><span class="sr-only">Dag</span></th><th scope="col">Temp</th><th scope="col">Nedbør</th><th scope="col">Vind</th></tr>
            </thead>
            <tbody>
              <tr v-for="d in data.weather" :key="d.date.getTime()">
                <th scope="row">{{ weekday(d.date) }}</th>
                <td class="num">{{ fmt(d.temp) }}°</td>
                <td class="num">{{ fmt(d.precip, 1) }} mm</td>
                <td class="num">{{ fmt(d.wind, 1) }} m/s</td>
              </tr>
            </tbody>
          </table>
          <ul class="explain-list faint">
            <li><Thermometer :size="13" /> Kulde øker forbruket til oppvarming.</li>
            <li><Droplets :size="13" /> Nedbør fyller magasinene (snø først når den smelter).</li>
            <li><Wind :size="13" /> Mye vind gir billig vindkraft her og i nabolandene.</li>
          </ul>
        </div>
      </div>

      <!-- Areas -->
      <section class="card rise" style="--i: 6">
        <h2 class="section-title">Snittpris i dag</h2>
        <ul class="compare">
          <li v-for="r in comparison" :key="r.key" :class="{ own: r.own }">
            <span class="c-label">{{ r.label }}</span>
            <span class="c-track"><span class="c-bar" :style="{ width: `${(Math.max(r.ore, 0) / compMax) * 100}%` }" /></span>
            <span class="c-val num">{{ fmt(r.ore) }}</span>
          </li>
        </ul>
        <p class="chart-note faint">øre/kWh {{ vat && data.area !== "NO4" ? "med mva" : "uten mva" }}. Tyskland er regnet om fra EUR/MWh.</p>
      </section>

      <!-- Nordic balance -->
      <section v-if="data.balance" class="card rise" style="--i: 7">
        <h2 class="section-title">Norden og Baltikum nå</h2>
        <div class="table-wrap">
          <table class="nordic">
            <thead>
              <tr><th scope="col">Land</th><th scope="col">Produksjon</th><th scope="col">Forbruk</th><th scope="col">Netto</th></tr>
            </thead>
            <tbody>
              <tr v-for="c in data.balance.countries" :key="c.code">
                <th scope="row">{{ c.name }}</th>
                <td class="num">{{ n(c.production) }}</td>
                <td class="num">{{ n(c.consumption) }}</td>
                <td class="num" :class="c.netExchange <= 0 ? 'good' : 'muted'">
                  {{ c.netExchange <= 0 ? "Eksport" : "Import" }} {{ n(Math.abs(c.netExchange)) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="chart-note faint">Alle tall i MW. Målt {{ data.balance.measuredAt.toLocaleTimeString("nb-NO", { hour: "2-digit", minute: "2-digit" }) }}. Statnett får ikke alltid ferske tall fra alle land, så enkelte verdier kan være eldre.</p>
      </section>

      <p class="sources faint">
        Strømpriser fra <a href="https://www.hvakosterstrommen.no" target="_blank" rel="noopener">Hva koster strømmen.no</a>.
        Kraftbalanse fra Statnett. Magasin fra NVE. Tyske priser fra Energy-Charts (Bundesnetzagentur | SMARD.de, CC BY 4.0).
        Vær fra Open-Meteo.
      </p>
    </template>
  </div>
</template>

<style scoped>
.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.controls .segmented:first-child { flex: 1 1 260px; }
.controls .vat { flex: 0 0 auto; }

.stats {
  display: grid;
  grid-template-columns: 1.4fr repeat(3, 1fr);
  gap: 12px;
}

@media (max-width: 720px) {
  .stats { grid-template-columns: 1fr 1fr; }
  .stats .hero,
  .stats .stat:last-child { grid-column: 1 / -1; }
}

.stat { display: flex; flex-direction: column; gap: 4px; padding: 16px; }
.stat p { margin: 0; }
.small { font-size: 13px; display: flex; align-items: center; gap: 6px; }
.big { font-family: var(--font-display); font-size: 44px; font-weight: 600; line-height: 1.05; letter-spacing: -0.02em; }
.mid { margin: 0; font-family: var(--font-display); font-size: 24px; font-weight: 600; }
.unit { font-family: var(--font-sans); font-size: 15px; font-weight: 500; color: var(--text-muted); }
.good { color: #4ade80; }
.bad { color: #fb923c; }
.tomorrow-wait { margin-top: 6px !important; }

.chart-card { padding: 16px; }
.chart-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 6px 12px; }
.chart-head .section-title { padding: 0; }
.readout { margin: 0; display: flex; gap: 10px; font-size: 14px; }
.chart { margin-top: 8px; width: 100%; overflow: hidden; }
.chart svg { display: block; outline: none; touch-action: pan-y; }
.chart svg:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; border-radius: 8px; }

.grid line { stroke: var(--border); stroke-width: 1; }
.grid text, .axis text { fill: var(--text-faint); font-size: 11px; font-variant-numeric: tabular-nums; }
.day-split { stroke: var(--border-strong); stroke-width: 1; }
.bar { fill: #0fb5a3; transition: opacity 0.15s; }
.bar.past { opacity: 0.35; }
.bar.now { fill: #5eead4; }
.bar.on { fill: #99f6e4; opacity: 1; }
.avg { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 4 4; }
.chart-note { margin: 8px 0 0; font-size: 12px; }

.tip { display: grid; grid-template-columns: auto 1fr; gap: 12px; align-items: start; }
.tip-icon { color: var(--accent); margin-top: 2px; }
.tip-title { margin: 0 0 2px; font-weight: 600; }
.tip p { margin: 0; }

.factors {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  gap: 12px;
}

.factor { display: flex; flex-direction: column; gap: 6px; padding: 16px; }
.factor p { margin: 0; }
.factor-head { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--text-muted); }
.explain { font-size: 13px; line-height: 1.45; margin-top: 4px !important; }
.go { margin-top: auto; padding-top: 6px; display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: var(--accent); }

.mix { display: flex; gap: 2px; height: 12px; margin-top: 6px; border-radius: 4px; overflow: hidden; }
.mix span { min-width: 3px; }
.legend { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; }
.legend li { display: flex; align-items: center; gap: 6px; }
.sw { width: 10px; height: 10px; border-radius: 3px; }

.wx { width: 100%; border-collapse: collapse; font-size: 13px; }
.wx th, .wx td { padding: 4px 0; text-align: right; }
.wx thead th { color: var(--text-faint); font-weight: 500; font-size: 12px; }
.wx tbody th { text-align: left; font-weight: 500; text-transform: capitalize; color: var(--text-muted); }
.explain-list { list-style: none; margin: 6px 0 0; padding: 0; font-size: 12px; display: grid; gap: 4px; }
.explain-list li { display: flex; gap: 6px; align-items: center; }

.compare { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; }
.compare li { display: grid; grid-template-columns: 92px 1fr 44px; align-items: center; gap: 10px; font-size: 14px; }
.c-label { color: var(--text-muted); white-space: nowrap; }
.own .c-label { color: var(--text); font-weight: 600; }
.c-track { height: 10px; border-radius: 4px; background: var(--surface); }
.c-bar { display: block; height: 100%; border-radius: 4px; background: rgba(148, 178, 230, 0.45); }
.own .c-bar { background: #0fb5a3; }
.c-val { text-align: right; }

.table-wrap { overflow-x: auto; margin-top: 8px; }
.nordic { width: 100%; border-collapse: collapse; font-size: 13px; }
.nordic th, .nordic td { padding: 8px 0; text-align: right; border-bottom: 1px solid var(--border); }
.nordic th:first-child { text-align: left; }
.nordic thead th { color: var(--text-faint); font-weight: 500; font-size: 12px; }
.nordic tbody th { font-weight: 500; }

.sources { font-size: 12px; line-height: 1.5; }
.sources a { color: var(--text-muted); text-decoration: underline; }

.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
