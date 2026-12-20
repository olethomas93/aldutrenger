<script setup lang="ts">
import { computed } from "vue";
import { Waves, ArrowUp, ArrowDown } from "lucide-vue-next";
import { useLiveData } from "@/composables/useLiveData";
import { getTide } from "@/api";
import { formatTime, relativeDay } from "@/utils/format";
import StateBlock from "@/components/StateBlock.vue";
import TideChart from "@/components/TideChart.vue";
import SalmonSection from "@/components/SalmonSection.vue";
import WaveCard from "@/components/WaveCard.vue";
import { getWaves } from "@/api";

const { data, error, loading, reload } = useLiveData(getTide, 5 * 60_000);
const waves = useLiveData(getWaves, 30 * 60_000);

const upcoming = computed(() =>
  (data.value?.extremes ?? []).filter((e) => e.time.getTime() > Date.now()).slice(0, 6),
);

const trend = computed(() => {
  const d = data.value;
  if (!d?.nextHigh || !d.nextLow) return null;
  return d.nextHigh.time < d.nextLow.time ? "Stigende" : "Synkende";
});
</script>

<template>
  <div class="page">
    <header class="page-title rise">
      <span class="eyebrow">Hav</span>
      <h1>Tidevann</h1>
      <p v-if="data?.station">Målestasjon {{ data.station }} · Kartverket</p>
      <p v-else>Vannstand fra Kartverket</p>
    </header>

    <StateBlock v-if="!data" :loading="loading" :error="error" :height="320" @retry="reload" />

    <template v-else>
      <div class="stats rise" style="--i: 1">
        <div class="card stat now">
          <span class="stat-label"><Waves :size="15" /> Vannstand nå</span>
          <span class="stat-value num">
            {{ data.current ? Math.round(data.current.value) : "–" }}<small>cm</small>
          </span>
          <span v-if="trend" class="stat-sub">{{ trend }}</span>
        </div>
        <div class="card stat">
          <span class="stat-label"><ArrowUp :size="15" /> Neste høyvann</span>
          <span class="stat-value num">{{ data.nextHigh ? formatTime(data.nextHigh.time) : "–" }}</span>
          <span v-if="data.nextHigh" class="stat-sub">{{ Math.round(data.nextHigh.value) }} cm</span>
        </div>
        <div class="card stat">
          <span class="stat-label"><ArrowDown :size="15" /> Neste lavvann</span>
          <span class="stat-value num">{{ data.nextLow ? formatTime(data.nextLow.time) : "–" }}</span>
          <span v-if="data.nextLow" class="stat-sub">{{ Math.round(data.nextLow.value) }} cm</span>
        </div>
      </div>

      <section class="card chart-card rise" style="--i: 2">
        <header class="chart-head">
          <h2 class="section-title">Vannstand gjennom døgnet</h2>
          <p class="faint unit">cm over sjøkartnull</p>
        </header>
        <TideChart v-if="data.curve.length > 1" :curve="data.curve" :extremes="data.extremes" />
      </section>

      <section class="rise" style="--i: 3">
        <h2 class="section-title">Kommende flo og fjære</h2>
        <table class="card table">
          <thead class="sr-only">
            <tr><th>Type</th><th>Dag</th><th>Tid</th><th>Nivå</th></tr>
          </thead>
          <tbody>
            <tr v-for="e in upcoming" :key="e.time.getTime()">
              <td>
                <span class="kind" :class="e.kind">
                  <component :is="e.kind === 'high' ? ArrowUp : ArrowDown" :size="14" />
                  {{ e.kind === "high" ? "Høyvann" : "Lavvann" }}
                </span>
              </td>
              <td class="muted">{{ relativeDay(e.time) }}</td>
              <td class="num tabular">{{ formatTime(e.time) }}</td>
              <td class="num tabular right">{{ Math.round(e.value) }} cm</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <WaveCard v-if="waves.data.value" class="rise" style="--i: 4" :data="waves.data.value" />
    <p v-else-if="waves.error.value" class="card muted small-note">{{ waves.error.value }}</p>


    <SalmonSection class="rise" style="--i: 6" />
  </div>
</template>

<style scoped>
.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px;
}

.stat.now {
  background:
    radial-gradient(120% 100% at 0% 100%, rgba(79, 195, 247, 0.2), transparent 60%),
    linear-gradient(180deg, var(--surface-strong), var(--surface));
}

.stat-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.stat-label svg { color: var(--sea); flex-shrink: 0; }

.stat-value {
  font-size: clamp(24px, 6vw, 34px);
  line-height: 1.1;
  margin-top: 6px;
}

.stat-value small {
  font-size: 0.45em;
  margin-left: 3px;
  color: var(--text-muted);
  font-weight: 500;
}

.stat-sub { font-size: 13px; color: var(--text-faint); }

.chart-card { padding: 18px 14px 10px; }
.chart-head { padding: 0 4px 8px; }
.chart-head .section-title { padding: 0; }
.unit { font-size: 12px; margin-top: 2px; }

.table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  padding: 4px 18px;
}

.table td {
  padding: 12px 0;
  border-bottom: 1px solid var(--border);
}

.table tr:last-child td { border-bottom: 0; }
.right { text-align: right; }
.small-note { font-size: 14px; }

.kind {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
}

.kind svg { color: var(--sea); }

@media (max-width: 520px) {
  .stats { grid-template-columns: 1fr 1fr; }
  .stat.now { grid-column: 1 / -1; }
}
</style>
