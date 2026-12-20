<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue";
import { Camera, ExternalLink } from "lucide-vue-next";
import { useLiveData } from "@/composables/useLiveData";
import { getWebcams } from "@/api";
import { formatDistance } from "@/utils/format";

// Windy's image links expire after ~10 minutes, so refresh the list every 8.
const { data, error, loading } = useLiveData(getWebcams, 8 * 60_000);

const INITIAL = 6;
const showAll = ref(false);
const cams = computed(() => {
  const all = data.value?.cams ?? [];
  return showAll.value ? all : all.slice(0, INITIAL);
});

// Local cameras update in place; a fresh still every 30 s is lighter on mobile data than a stream.
const tick = ref(Date.now());
const failed = reactive(new Set<string>());
let timer: number | undefined;
onMounted(() => (timer = window.setInterval(() => (tick.value = Date.now()), 30_000)));
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <div>
    <div v-if="loading && !data" class="cams">
      <div v-for="n in 3" :key="n" class="cam card skeleton" />
    </div>
    <p v-else-if="error && !data" class="muted">{{ error }}</p>

    <template v-else-if="data">
      <div class="cams">
        <a
          v-for="cam in cams"
          :key="cam.id"
          :href="cam.link"
          target="_blank"
          rel="noopener"
          class="cam card card--interactive"
        >
          <div class="offline" aria-hidden="true">
            <Camera :size="28" /><span>{{ failed.has(cam.id) ? "Kamera utilgjengelig" : "Laster bilde …" }}</span>
          </div>
          <img
            v-if="!failed.has(cam.id)"
            :src="cam.image(tick)"
            :alt="`Webkamera ${cam.name}`"
            loading="lazy"
            @error="failed.add(cam.id)"
          />
          <div class="overlay">
            <div class="meta">
              <strong>{{ cam.name }}</strong>
              <span>{{ [cam.place, formatDistance(cam.distanceKm)].filter(Boolean).join(" · ") }}</span>
            </div>
            <span class="pill open"><ExternalLink :size="13" /> {{ cam.source === "windy" ? "Åpne" : "Live" }}</span>
          </div>
        </a>
      </div>

      <button v-if="data.cams.length > INITIAL" class="btn more" @click="showAll = !showAll">
        {{ showAll ? "Vis færre" : `Vis alle ${data.cams.length} kameraer` }}
      </button>

      <p class="source faint">
        <template v-if="data.nearbyEnabled">
          Sortert etter avstand. Webkamera fra <a href="https://www.windy.com/" target="_blank" rel="noopener">Windy.com</a>.
        </template>
        <template v-else>Bare kameraene på Strandafjellet er satt opp ennå.</template>
      </p>
    </template>
  </div>
</template>

<style scoped>
.cams {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 14px;
}

.cam {
  padding: 0;
  overflow: hidden;
  aspect-ratio: 16 / 9;
}

.cam img {
  position: relative;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.6s var(--ease);
}

.cam:hover img { transform: scale(1.03); }

.offline {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 8px;
  color: var(--text-faint);
  font-size: 13px;
}

.overlay {
  position: absolute;
  inset: auto 0 0 0;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  padding: 28px 12px 12px;
  background: linear-gradient(0deg, rgba(7, 13, 24, 0.85), transparent);
}

.meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.meta strong {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.overlay .pill {
  flex: none;
  background: rgba(7, 13, 24, 0.6);
  color: var(--text);
  backdrop-filter: blur(8px);
}

.more { margin-top: 14px; }

.source {
  margin: 12px 0 0;
  font-size: 12px;
}

.source a { color: var(--text-muted); text-decoration: underline; }
</style>
