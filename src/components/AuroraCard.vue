<script setup lang="ts">
import { computed, ref } from "vue";
import { Sparkles, Cloud } from "lucide-vue-next";
import type { AuroraOutlook, KpPoint } from "@/api/aurora";
import { formatHour, relativeDay } from "@/utils/format";

const props = defineProps<{ data: AuroraOutlook; cloudTonight: number | null }>();

const verdict = computed(() => {
  const p = props.data.probability;
  const cloudy = (props.cloudTonight ?? 0) >= 70;
  if (p >= 30) return cloudy ? "Sterkt nordlys, men mye skyer" : "Gode muligheter for nordlys";
  if (p >= 10) return cloudy ? "Mulig nordlys, men mye skyer" : "Mulig nordlys";
  if (props.data.kpMaxTonight >= 5) return "Geomagnetisk storm i vente";
  return "Lite sannsynlig her nå";
});

const glow = computed(() => Math.min(1, props.data.probability / 40 + 0.15));

// ---- Kp bars (3-hour bins) ----
const bars = computed(() => props.data.kp.slice(0, 24));
const MAX_KP = 9;
const W = 18;
const GAP = 4;
const H = 110;
const chartWidth = computed(() => bars.value.length * (W + GAP));
const barHeight = (kp: number) => Math.max(3, (kp / MAX_KP) * H);

const hover = ref<KpPoint | null>(null);
const hoverX = ref(0);
const show = (k: KpPoint, i: number) => {
  hover.value = k;
  hoverX.value = i * (W + GAP) + W / 2;
};

const kindLabel = (k: KpPoint) => (k.kind === "predicted" ? "varslet" : "målt");

// Day labels where a new day starts
const dayMarks = computed(() =>
  bars.value
    .map((k, i) => ({ k, i }))
    .filter(({ k, i }) => i === 0 || k.time.getDate() !== bars.value[i - 1].time.getDate()),
);
</script>

<template>
  <section class="card aurora" :style="{ '--glow': glow }">
    <div class="sky" aria-hidden="true" />
    <header class="head">
      <span class="eyebrow"><Sparkles :size="13" /> Nordlys</span>
      <span class="faint small">NOAA · oppdatert {{ formatHour(data.forecastTime) }}:00</span>
    </header>

    <div class="main">
      <p class="prob num">{{ data.probability }}<small>%</small></p>
      <div>
        <p class="verdict">{{ verdict }}</p>
        <p class="muted small">Sannsynlighet for nordlys over deg den neste timen</p>
      </div>
    </div>

    <dl class="stats">
      <div><dt>Kp nå</dt><dd class="num">{{ data.kpNow.toFixed(1) }}</dd></div>
      <div><dt>Kp maks i natt</dt><dd class="num">{{ data.kpMaxTonight.toFixed(1) }}</dd></div>
      <div v-if="cloudTonight !== null">
        <dt><Cloud :size="13" /> Skyer i kveld</dt>
        <dd class="num">{{ Math.round(cloudTonight) }} %</dd>
      </div>
    </dl>

    <div class="chart-head">
      <h3 class="section-title">Kp-indeks neste døgn</h3>
      <span class="legend">
        <span class="key observed" /> Målt
        <span class="key predicted" /> Varslet
      </span>
    </div>
    <div class="chart" @mouseleave="hover = null">
      <svg :width="chartWidth" :height="H + 22" role="img" aria-label="Kp-indeks per tre timer">
        <line v-for="v in [3, 6]" :key="v" class="grid" x1="0" :x2="chartWidth" :y1="H - (v / MAX_KP) * H" :y2="H - (v / MAX_KP) * H" />
        <text v-for="v in [3, 6]" :key="`t${v}`" class="tick" x="0" :y="H - (v / MAX_KP) * H - 4">{{ v }}</text>
        <g
          v-for="(k, i) in bars"
          :key="k.time.getTime()"
          tabindex="0"
          :aria-label="`${relativeDay(k.time)} kl. ${formatHour(k.time)}: Kp ${k.kp.toFixed(1)}, ${kindLabel(k)}`"
          @mouseenter="show(k, i)"
          @focus="show(k, i)"
          @blur="hover = null"
        >
          <rect class="hit" :x="i * (W + GAP)" y="0" :width="W + GAP" :height="H" />
          <path
            :class="['bar', k.kind === 'predicted' ? 'predicted' : 'observed', { on: hover === k }]"
            :d="`M${i * (W + GAP)},${H} V${H - barHeight(k.kp) + 4} q0,-4 4,-4 h${W - 8} q4,0 4,4 V${H} Z`"
          />
        </g>
        <text v-for="m in dayMarks" :key="m.i" class="day" :x="m.i * (W + GAP)" :y="H + 16">
          {{ relativeDay(m.k.time) }}
        </text>
      </svg>
      <div v-if="hover" class="tooltip" :style="{ left: `${hoverX}px` }">
        <span class="muted">{{ relativeDay(hover.time) }} kl. {{ formatHour(hover.time) }}</span>
        <strong>Kp {{ hover.kp.toFixed(1) }}</strong>
        <span class="faint">{{ kindLabel(hover) }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.aurora {
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sky {
  position: absolute;
  inset: -60% -40% auto -40%;
  height: 160%;
  background:
    radial-gradient(40% 30% at 30% 40%, rgba(74, 222, 128, 0.55), transparent 70%),
    radial-gradient(35% 25% at 65% 30%, rgba(45, 212, 191, 0.45), transparent 70%),
    radial-gradient(30% 25% at 80% 50%, rgba(167, 139, 250, 0.4), transparent 70%);
  filter: blur(30px);
  opacity: calc(var(--glow) * 0.6);
  animation: sway 14s ease-in-out infinite alternate;
  pointer-events: none;
}

@keyframes sway {
  from { transform: translateX(-4%) skewX(-6deg); }
  to { transform: translateX(6%) skewX(8deg); }
}

.head, .main, .stats, .chart-head, .chart { position: relative; }

.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.eyebrow { display: inline-flex; align-items: center; gap: 6px; }
.small { font-size: 12px; }

.main {
  display: flex;
  align-items: center;
  gap: 18px;
}

.prob {
  font-size: 56px;
  line-height: 1;
  font-weight: 500;
}

.prob small { font-size: 0.4em; color: var(--text-muted); margin-left: 2px; }
.verdict { font-size: 17px; font-weight: 600; }

.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin: 0;
}

.stats > div {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: rgba(7, 13, 24, 0.35);
  border: 1px solid var(--border);
}

.stats dt { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--text-muted); }
.stats dd { margin: 2px 0 0; font-size: 18px; }

.chart-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.chart-head .section-title { padding: 0; }

.legend {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.key { width: 10px; height: 10px; border-radius: 3px; margin-left: 6px; }
.key.observed { background: #4ade80; }
.key.predicted { background: rgba(74, 222, 128, 0.4); }

.chart {
  overflow-x: auto;
  scrollbar-width: none;
}

svg { overflow: visible; }
.grid { stroke: rgba(170, 200, 255, 0.08); }
.tick, .day { fill: var(--text-faint); font-size: 11px; }
.hit { fill: transparent; }
.bar { transition: opacity 0.15s; }
.bar.observed { fill: #4ade80; }
.bar.predicted { fill: rgba(74, 222, 128, 0.4); }
.bar.on { filter: brightness(1.3); }
g:focus { outline: none; }
g:focus-visible .bar { stroke: var(--text); stroke-width: 1.5; }

.tooltip {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  padding: 6px 10px;
  border-radius: 10px;
  background: rgba(13, 22, 38, 0.95);
  border: 1px solid var(--border-strong);
  font-size: 12px;
  white-space: nowrap;
  pointer-events: none;
}

.tooltip strong { font-family: var(--font-display); font-size: 15px; }

@media (max-width: 420px) {
  .stats dd { font-size: 16px; }
}
</style>
