<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { Bus, TramFront, TrainFront, Ship, Plane, MapPin, ExternalLink } from "lucide-vue-next";
import { useLiveData } from "@/composables/useLiveData";
import { getDepartures } from "@/api";
import { formatTime, minutesUntil } from "@/utils/format";
import StateBlock from "@/components/StateBlock.vue";

const { data, error, loading, reload, updated } = useLiveData(getDepartures, 30_000);

// Re-render countdowns every 15 s between fetches.
const now = ref(Date.now());
let timer: number | undefined;
onMounted(() => (timer = window.setInterval(() => (now.value = Date.now()), 15_000)));
onUnmounted(() => clearInterval(timer));

const MODES: Record<string, { icon: unknown; color: string; name: string }> = {
  bus: { icon: Bus, color: "#f87171", name: "Buss" },
  coach: { icon: Bus, color: "#fb923c", name: "Ekspressbuss" },
  tram: { icon: TramFront, color: "#60a5fa", name: "Trikk" },
  metro: { icon: TrainFront, color: "#fb923c", name: "T-bane" },
  rail: { icon: TrainFront, color: "#a78bfa", name: "Tog" },
  water: { icon: Ship, color: "#22d3ee", name: "Båt" },
  air: { icon: Plane, color: "#f472b6", name: "Fly" },
};
const mode = (m: string) => MODES[m] ?? MODES.bus;

const when = (d: Date) => {
  void now.value;
  const m = minutesUntil(d);
  if (m <= 0) return "Nå";
  if (m < 15) return `${m} min`;
  return formatTime(d);
};

const distance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
</script>

<template>
  <div class="page">
    <header class="page-title rise">
      <span class="eyebrow">Reise</span>
      <h1>Avganger i nærheten</h1>
      <p class="live">
        <span class="live-dot" /> Sanntid fra Entur
        <span v-if="updated" class="faint">· oppdatert {{ formatTime(updated) }}</span>
      </p>
    </header>

    <StateBlock v-if="!data" :loading="loading" :error="error" :height="260" @retry="reload" />

    <div v-else-if="data.length === 0" class="card empty">
      <MapPin :size="22" />
      <p>Fant ingen holdeplasser med avganger innen 2 km de neste to timene.</p>
    </div>

    <div v-else class="stops">
      <section v-for="(stop, i) in data" :key="stop.id" class="card stop rise" :style="{ '--i': i + 1 }">
        <header class="stop-head">
          <h2>{{ stop.name }}</h2>
          <span class="pill"><MapPin :size="12" /> {{ distance(stop.distance) }}</span>
        </header>
        <ul>
          <li v-for="d in stop.departures" :key="`${d.line}-${d.time.getTime()}`" class="dep">
            <span class="line" :style="{ '--c': mode(d.mode).color }" :title="mode(d.mode).name">
              <component :is="mode(d.mode).icon" :size="14" :stroke-width="2.2" />
              {{ d.line }}
            </span>
            <span class="dest">{{ d.destination }}</span>
            <span class="time num tabular" :class="{ soon: minutesUntil(d.time) < 5 }">
              <span v-if="d.realtime" class="rt" title="Sanntid" />
              {{ when(d.time) }}
            </span>
          </li>
        </ul>
      </section>
    </div>

    <a class="btn plan" href="https://entur.no" target="_blank" rel="noopener">
      Planlegg reise på entur.no <ExternalLink :size="14" />
    </a>
  </div>
</template>

<style scoped>
.live {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stops {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
}

.stop { padding: 18px 18px 8px; }

.stop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.stop-head h2 { font-size: 18px; }

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.dep {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--border);
}

.line {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 54px;
  padding: 4px 8px;
  border-radius: 8px;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 14px;
  color: var(--c);
  background: color-mix(in srgb, var(--c) 16%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent);
}

.dest {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.time {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 16px;
}

.time.soon { color: var(--accent); }

.rt {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 8px var(--accent);
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  text-align: center;
  color: var(--text-muted);
}

.plan { align-self: center; }
</style>
