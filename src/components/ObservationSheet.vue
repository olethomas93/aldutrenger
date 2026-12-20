<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { X, ExternalLink, Mountain } from "lucide-vue-next";
import { fetchObservation, regobsUrl, type ObservationDetail } from "@/api/regobs";
import { errorMessage, formatTime, relativeDay } from "@/utils/format";

const props = defineProps<{ id: number }>();
const emit = defineEmits<{ close: [] }>();

const detail = ref<ObservationDetail | null>(null);
const error = ref<string | null>(null);

const onKey = (e: KeyboardEvent) => e.key === "Escape" && emit("close");

onMounted(async () => {
  document.addEventListener("keydown", onKey);
  document.body.style.overflow = "hidden";
  try {
    detail.value = await fetchObservation(props.id);
  } catch (e) {
    error.value = errorMessage(e);
  }
});

onUnmounted(() => {
  document.removeEventListener("keydown", onKey);
  document.body.style.overflow = "";
});
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <article class="sheet" role="dialog" aria-modal="true" aria-label="Observasjon fra regObs">
      <button class="close" aria-label="Lukk" @click="emit('close')"><X :size="20" /></button>

      <p v-if="error" class="muted">{{ error }}</p>
      <div v-else-if="!detail" class="skeleton" style="height: 240px" />

      <template v-else>
        <header>
          <p class="eyebrow">{{ detail.hazardName }} · regObs</p>
          <h2>{{ detail.place }}</h2>
          <p class="muted small">
            {{ relativeDay(detail.time, true) }} kl. {{ formatTime(detail.time) }} · {{ detail.observer }}
            <template v-if="detail.height"> · <Mountain :size="12" class="inline" /> {{ detail.height }} moh.</template>
          </p>
        </header>

        <div v-if="detail.images.length" class="images scroller">
          <figure v-for="img in detail.images" :key="img.url">
            <img :src="img.url" :alt="img.caption || 'Bilde fra observasjonen'" loading="lazy" />
            <figcaption v-if="img.caption">{{ img.caption }}</figcaption>
          </figure>
        </div>

        <section v-for="s in detail.sections" :key="s.name" class="section">
          <h3>{{ s.name }}</h3>
          <dl>
            <template v-for="f in s.facts" :key="f.label + f.value">
              <dt>{{ f.label }}</dt>
              <dd>{{ f.value }}</dd>
            </template>
          </dl>
        </section>

        <a class="btn" :href="regobsUrl(detail.id)" target="_blank" rel="noopener">
          Åpne i regObs <ExternalLink :size="14" />
        </a>
      </template>
    </article>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(3, 7, 15, 0.6);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  animation: fade 0.2s ease;
}

.sheet {
  position: relative;
  width: min(640px, 100%);
  max-height: 88dvh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 24px 20px calc(24px + env(safe-area-inset-bottom, 0px));
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  background: rgba(13, 22, 38, 0.98);
  border: 1px solid var(--border-strong);
  border-bottom: 0;
  animation: up 0.35s var(--ease);
}

@media (min-width: 700px) {
  .backdrop { align-items: center; }
  .sheet { border-radius: var(--radius-lg); border-bottom: 1px solid var(--border-strong); }
}

.close {
  position: absolute;
  top: 14px;
  right: 14px;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 12px;
  background: var(--surface);
  color: var(--text-muted);
}

header { padding-right: 40px; }
header h2 { font-size: 22px; margin: 4px 0; }
.small { font-size: 13px; }
.inline { display: inline; vertical-align: -1px; }

.images { gap: 10px; }

figure {
  margin: 0;
  width: min(78%, 320px);
}

figure img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: var(--radius-sm);
  background: var(--surface);
}

figcaption {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 4px;
}

.section h3 {
  font-size: 14px;
  margin-bottom: 6px;
  color: var(--accent);
}

dl {
  display: grid;
  grid-template-columns: minmax(90px, 30%) 1fr;
  gap: 4px 12px;
  margin: 0;
  font-size: 14px;
}

dt { color: var(--text-muted); }
dd { margin: 0; white-space: pre-line; }

.btn { align-self: flex-start; }

@keyframes fade { from { opacity: 0; } }
@keyframes up { from { transform: translateY(24px); opacity: 0; } }
</style>
