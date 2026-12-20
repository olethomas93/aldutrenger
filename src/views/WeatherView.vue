<script setup lang="ts">
import { computed } from "vue";
import { Wind, Droplets, Umbrella, Navigation } from "lucide-vue-next";
import { useLiveData } from "@/composables/useLiveData";
import { useLocation } from "@/composables/useLocation";
import { getAurora, getForecast } from "@/api";
import { describeSymbol, symbolUrl } from "@/utils/symbols";
import { formatHour, relativeDay, round, windDirection } from "@/utils/format";
import StateBlock from "@/components/StateBlock.vue";
import AuroraCard from "@/components/AuroraCard.vue";

const { placeName } = useLocation();
const { data, error, loading, reload } = useLiveData(getForecast, 10 * 60_000);
const aurora = useLiveData(getAurora, 15 * 60_000);

/** Average cloud cover over the coming dark hours (18–03), within the next 12 hours. */
const cloudTonight = computed(() => {
  const hrs = data.value?.hours.slice(0, 12) ?? [];
  const dark = hrs.filter((h) => h.time.getHours() >= 18 || h.time.getHours() <= 3);
  const pick = dark.length ? dark : hrs.slice(0, 6);
  return pick.length ? pick.reduce((s, h) => s + h.cloud, 0) / pick.length : null;
});

const now = computed(() => data.value?.now);
const hours = computed(() => data.value?.hours.slice(0, 24) ?? []);
const days = computed(() => data.value?.days ?? []);

// Shared scale so every day's range bar is comparable.
const range = computed(() => {
  const d = days.value;
  if (!d.length) return { min: 0, max: 1 };
  return { min: Math.min(...d.map((x) => x.min)), max: Math.max(...d.map((x) => x.max)) };
});

const barStyle = (min: number, max: number) => {
  const span = range.value.max - range.value.min || 1;
  const left = ((min - range.value.min) / span) * 100;
  const width = Math.max(((max - min) / span) * 100, 4);
  return { left: `${left}%`, width: `${width}%` };
};
</script>

<template>
  <div class="page">
    <header class="page-title rise">
      <span class="eyebrow">Vær</span>
      <h1>{{ placeName || "Værmelding" }}</h1>
      <p>Data fra Meteorologisk institutt</p>
    </header>

    <StateBlock v-if="!now" :loading="loading" :error="error" :height="300" @retry="reload" />

    <template v-else>
      <section class="card now rise" style="--i: 1">
        <img :src="symbolUrl(now.symbol)" alt="" class="now-icon" />
        <div class="now-text">
          <p class="now-temp num">{{ round(now.temp) }}°</p>
          <p class="now-desc">{{ describeSymbol(now.symbol) }}</p>
        </div>
        <dl class="now-stats">
          <div>
            <dt><Wind :size="15" /> Vind</dt>
            <dd>
              {{ round(now.wind) }} m/s
              <span class="dir">
                <Navigation :size="12" :style="{ transform: `rotate(${now.windDir + 180}deg)` }" />
                {{ windDirection(now.windDir) }}
              </span>
            </dd>
          </div>
          <div>
            <dt><Umbrella :size="15" /> Nedbør</dt>
            <dd>{{ now.precip.toFixed(1) }} mm</dd>
          </div>
          <div>
            <dt><Droplets :size="15" /> Fuktighet</dt>
            <dd>{{ round(now.humidity) }} %</dd>
          </div>
        </dl>
      </section>

      <section class="rise" style="--i: 2">
        <h2 class="section-title">Neste 24 timer</h2>
        <div class="scroller hours">
          <div v-for="(h, i) in hours" :key="h.time.toISOString()" class="hour" :class="{ first: i === 0 }">
            <span class="hour-time">{{ i === 0 ? "Nå" : formatHour(h.time) }}</span>
            <img :src="symbolUrl(h.symbol)" :alt="describeSymbol(h.symbol)" />
            <span class="hour-temp num" :class="{ cold: h.temp < 0 }">{{ round(h.temp) }}°</span>
            <span class="hour-rain" :class="{ none: h.precip === 0 }">
              {{ h.precip > 0 ? h.precip.toFixed(1) : "–" }}
            </span>
          </div>
        </div>
      </section>

      <AuroraCard
        v-if="aurora.data.value"
        class="rise"
        style="--i: 3"
        :data="aurora.data.value"
        :cloud-tonight="cloudTonight"
      />

      <section class="rise" style="--i: 4">
        <h2 class="section-title">Langtidsvarsel</h2>
        <ul class="card days">
          <li v-for="d in days" :key="d.date.toISOString()" class="day">
            <span class="day-name">{{ relativeDay(d.date) }}</span>
            <img :src="symbolUrl(d.symbol)" :alt="describeSymbol(d.symbol)" class="day-icon" />
            <span class="day-rain" :class="{ none: d.precip < 0.1 }">
              {{ d.precip >= 0.1 ? `${d.precip.toFixed(1)} mm` : "" }}
            </span>
            <span class="day-min num tabular">{{ round(d.min) }}°</span>
            <span class="track" :title="`${round(d.min)}° til ${round(d.max)}°`">
              <span class="bar" :style="barStyle(d.min, d.max)" />
            </span>
            <span class="day-max num tabular">{{ round(d.max) }}°</span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.now {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 8px 20px;
  padding: 24px;
}

.now-icon {
  width: clamp(96px, 26vw, 140px);
  filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.35));
}

.now-temp {
  font-size: clamp(64px, 16vw, 96px);
  line-height: 1;
  font-weight: 500;
}

.now-desc {
  font-size: 17px;
  font-weight: 500;
  color: var(--text-muted);
}

.now-stats {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin: 12px 0 0;
}

.now-stats > div {
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.now-stats dt {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.now-stats dd {
  margin: 4px 0 0;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 600;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
}

.dir {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--text-muted);
  font-family: var(--font-sans);
  font-weight: 500;
}

.dir svg { color: var(--accent); }

.section-title { margin-bottom: 10px; }

.hours { gap: 8px; }

.hour {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 64px;
  padding: 12px 0;
  border-radius: 18px;
  background: var(--surface);
  border: 1px solid var(--border);
}

.hour.first {
  background: linear-gradient(180deg, rgba(94, 234, 212, 0.16), rgba(94, 234, 212, 0.04));
  border-color: rgba(94, 234, 212, 0.3);
}

.hour-time { font-size: 12px; color: var(--text-muted); }
.hour img { width: 36px; height: 36px; }
.hour-temp { font-size: 17px; }
.hour-temp.cold { color: var(--cold); }
.hour-rain { font-size: 11px; color: var(--sea); }
.hour-rain.none { color: var(--text-faint); }

.days {
  list-style: none;
  margin: 0;
  padding: 6px 18px;
}

.day {
  display: grid;
  grid-template-columns: 76px 36px 1fr 34px minmax(60px, 2fr) 34px;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}

.day:last-child { border-bottom: 0; }

.day-name { font-weight: 500; }
.day-icon { width: 34px; height: 34px; }
.day-rain { font-size: 12px; color: var(--sea); }
.day-min { text-align: right; color: var(--text-muted); }
.day-max { text-align: left; }

.track {
  position: relative;
  height: 6px;
  border-radius: 999px;
  background: var(--surface-strong);
}

.bar {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--cold), var(--warm));
}

@media (max-width: 420px) {
  .now-stats dd { font-size: 16px; }
  .day { grid-template-columns: 64px 30px 1fr 30px minmax(40px, 1.5fr) 30px; gap: 8px; }
  .day-rain { font-size: 11px; }
}
</style>
