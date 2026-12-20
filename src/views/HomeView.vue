<script setup lang="ts">
import { computed } from "vue";
import { Waves, Mountain, Bus, Map, ArrowRight, Wind, Droplets, ArrowUp, ArrowDown } from "lucide-vue-next";
import { useLiveData } from "@/composables/useLiveData";
import { useLocation } from "@/composables/useLocation";
import { getAvalanche, getDepartures, getForecast, getTide } from "@/api";
import { describeSymbol, symbolUrl } from "@/utils/symbols";
import { formatTime, greeting, minutesUntil, round } from "@/utils/format";
import DangerBadge from "@/components/DangerBadge.vue";
import StateBlock from "@/components/StateBlock.vue";

const { placeName } = useLocation();
const weather = useLiveData(getForecast, 10 * 60_000);
const tide = useLiveData(getTide);
const avalanche = useLiveData(getAvalanche);
const travel = useLiveData(getDepartures, 30_000);

const now = computed(() => weather.data.value?.now);
const today = computed(() => weather.data.value?.days[0]);
const todayAvalanche = computed(() => avalanche.data.value?.[0]);

const nextTide = computed(() => {
  const t = tide.data.value;
  if (!t?.nextHigh || !t.nextLow) return t?.nextHigh ?? t?.nextLow;
  return t.nextHigh.time < t.nextLow.time ? t.nextHigh : t.nextLow;
});

const nextDeparture = computed(() => {
  const stop = travel.data.value?.[0];
  const dep = stop?.departures.find((d) => minutesUntil(d.time) >= 0);
  return stop && dep ? { stop, dep } : null;
});

const departureLabel = (d: Date) => {
  const m = minutesUntil(d);
  return m <= 0 ? "Nå" : m < 60 ? `${m} min` : formatTime(d);
};
</script>

<template>
  <div class="page">
    <section class="hello rise">
      <p class="eyebrow">{{ greeting() }}</p>
      <h1>Hva skal du ut på i dag?</h1>
    </section>

    <StateBlock
      v-if="!now"
      :loading="weather.loading.value"
      :error="weather.error.value"
      :height="220"
      @retry="weather.reload"
    />

    <RouterLink v-else to="/weather" class="card card--interactive hero rise" style="--i: 1">
      <div class="hero-main">
        <div>
          <p class="muted">{{ placeName || "Her" }} · nå</p>
          <p class="temp num">{{ round(now.temp) }}°</p>
          <p class="desc">{{ describeSymbol(now.symbol) }}</p>
        </div>
        <img :src="symbolUrl(now.symbol)" alt="" class="hero-icon" />
      </div>
      <div class="hero-stats">
        <span v-if="today" class="stat">
          <ArrowUp :size="14" />{{ round(today.max) }}°
          <ArrowDown :size="14" />{{ round(today.min) }}°
        </span>
        <span class="stat"><Wind :size="14" />{{ round(now.wind) }} m/s</span>
        <span class="stat"><Droplets :size="14" />{{ now.precip.toFixed(1) }} mm</span>
        <ArrowRight :size="18" class="go" />
      </div>
    </RouterLink>

    <div class="tiles">
      <RouterLink to="/sea" class="card card--interactive tile rise" style="--i: 2">
        <span class="tile-icon sea"><Waves :size="20" /></span>
        <p class="tile-label">Hav</p>
        <template v-if="nextTide">
          <p class="tile-value num">{{ formatTime(nextTide.time) }}</p>
          <p class="tile-sub">Neste {{ nextTide.kind === "high" ? "høyvann" : "lavvann" }}</p>
        </template>
        <p v-else-if="tide.error.value" class="tile-sub">Ingen tidevannsdata her</p>
        <div v-else class="skeleton line" />
      </RouterLink>

      <RouterLink to="/mountain" class="card card--interactive tile rise" style="--i: 3">
        <span class="tile-icon mountain"><Mountain :size="20" /></span>
        <p class="tile-label">Skredfare</p>
        <template v-if="todayAvalanche">
          <div class="tile-value danger">
            <DangerBadge :level="todayAvalanche.level" :size="30" />
            <span class="num">{{ todayAvalanche.levelName }}</span>
          </div>
          <p class="tile-sub">{{ todayAvalanche.region }}</p>
        </template>
        <p v-else-if="avalanche.error.value" class="tile-sub">Ikke tilgjengelig</p>
        <div v-else class="skeleton line" />
      </RouterLink>

      <RouterLink to="/travel" class="card card--interactive tile rise" style="--i: 4">
        <span class="tile-icon travel"><Bus :size="20" /></span>
        <p class="tile-label">Neste avgang</p>
        <template v-if="nextDeparture">
          <p class="tile-value num">{{ departureLabel(nextDeparture.dep.time) }}</p>
          <p class="tile-sub">
            {{ nextDeparture.dep.line }} {{ nextDeparture.dep.destination }} · {{ nextDeparture.stop.name }}
          </p>
        </template>
        <p v-else-if="travel.error.value || travel.data.value" class="tile-sub">Ingen avganger i nærheten</p>
        <div v-else class="skeleton line" />
      </RouterLink>

      <RouterLink to="/map" class="card card--interactive tile map-tile rise" style="--i: 5">
        <span class="tile-icon map"><Map :size="20" /></span>
        <p class="tile-label">Kart</p>
        <p class="tile-value num">Utforsk</p>
        <p class="tile-sub">Turstier, bratthet og bølger</p>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.hello {
  padding: 12px 4px 4px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hello h1 {
  font-size: clamp(30px, 7vw, 46px);
  max-width: 14ch;
  background: linear-gradient(120deg, #fff 30%, #a5f3e4 70%, #a5b4fc);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.hero {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  overflow: hidden;
}

.hero::after {
  content: "";
  position: absolute;
  width: 280px;
  height: 280px;
  right: -60px;
  top: -80px;
  background: radial-gradient(circle, rgba(245, 185, 95, 0.18), transparent 65%);
  pointer-events: none;
}

.hero-main {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.temp {
  font-size: clamp(72px, 18vw, 104px);
  line-height: 1;
  margin: 6px 0 4px;
  font-weight: 500;
}

.desc {
  font-size: 17px;
  font-weight: 500;
}

.hero-icon {
  width: clamp(110px, 30vw, 150px);
  height: auto;
  filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.35));
}

.hero-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 14px;
}

.stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.go {
  margin-left: auto;
  color: var(--accent);
  transition: transform 0.3s var(--ease);
}

.hero:hover .go { transform: translateX(4px); }

.tiles {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}

@media (min-width: 820px) {
  .tiles { grid-template-columns: repeat(4, 1fr); }
}

.tile {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 160px;
  padding: 18px;
}

.tile-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  margin-bottom: auto;
}

.tile-icon.sea { background: rgba(79, 195, 247, 0.14); color: var(--sea); }
.tile-icon.mountain { background: rgba(165, 180, 252, 0.14); color: #a5b4fc; }
.tile-icon.travel { background: rgba(245, 185, 95, 0.14); color: var(--warm); }
.tile-icon.map { background: rgba(94, 234, 212, 0.14); color: var(--accent); }

.tile-label {
  margin-top: 16px;
  font-size: 13px;
  color: var(--text-muted);
}

.tile-value {
  font-size: 24px;
  line-height: 1.2;
}

.tile-value.danger {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 20px;
}

.tile-sub {
  font-size: 13px;
  color: var(--text-faint);
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.line {
  height: 28px;
  border-radius: 8px;
  margin-top: 4px;
}

.map-tile {
  background:
    radial-gradient(120% 120% at 100% 100%, rgba(94, 234, 212, 0.14), transparent 60%),
    linear-gradient(180deg, var(--surface-strong), var(--surface));
}
</style>
