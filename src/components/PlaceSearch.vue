<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { Search, LocateFixed, MapPin, X, LoaderCircle } from "lucide-vue-next";
import { searchPlaces, type Place } from "@/api/places";
import { useLocation } from "@/composables/useLocation";

const emit = defineEmits<{ close: [] }>();
const { choosePlace, locate, status } = useLocation();

const query = ref("");
const results = ref<Place[]>([]);
const loading = ref(false);
const failed = ref(false);
const active = ref(0);
const input = ref<HTMLInputElement>();

let timer: number | undefined;
let abort: AbortController | undefined;

watch(query, (q) => {
  clearTimeout(timer);
  abort?.abort();
  if (q.trim().length < 2) {
    results.value = [];
    loading.value = false;
    return;
  }
  loading.value = true;
  timer = window.setTimeout(async () => {
    abort = new AbortController();
    try {
      results.value = await searchPlaces(q, abort.signal);
      failed.value = false;
      active.value = 0;
    } catch (e) {
      if ((e as Error).name !== "AbortError") failed.value = true;
    } finally {
      loading.value = false;
    }
  }, 250);
});

function pick(p: Place) {
  choosePlace({ lat: p.lat, lon: p.lon, name: p.name });
  emit("close");
}

function useMine() {
  locate(true);
  emit("close");
}

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") emit("close");
  if (!results.value.length) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    active.value = (active.value + 1) % results.value.length;
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    active.value = (active.value - 1 + results.value.length) % results.value.length;
  } else if (e.key === "Enter") {
    pick(results.value[active.value]);
  }
}

onMounted(() => {
  nextTick(() => input.value?.focus());
  document.body.style.overflow = "hidden";
});
onUnmounted(() => {
  document.body.style.overflow = "";
  clearTimeout(timer);
  abort?.abort();
});
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Velg sted">
      <div class="field">
        <Search :size="18" class="icon" />
        <input
          ref="input"
          v-model="query"
          type="search"
          placeholder="Søk etter sted, fjell eller hytte"
          autocomplete="off"
          role="combobox"
          aria-controls="place-results"
          :aria-expanded="results.length > 0"
          @keydown="onKey"
        />
        <LoaderCircle v-if="loading" :size="16" class="spin" />
        <button class="close" aria-label="Lukk" @click="emit('close')"><X :size="18" /></button>
      </div>

      <button class="mine" @click="useMine">
        <LocateFixed :size="18" />
        <span>Bruk min posisjon</span>
        <span v-if="status === 'ready'" class="faint">(i bruk)</span>
      </button>

      <ul id="place-results" role="listbox">
        <li
          v-for="(p, i) in results"
          :key="p.id"
          role="option"
          :aria-selected="i === active"
          :class="{ active: i === active }"
          @click="pick(p)"
          @mouseenter="active = i"
        >
          <MapPin :size="16" class="pin" />
          <div>
            <p class="name">{{ p.name }}</p>
            <p class="meta">{{ p.type }}<template v-if="p.area"> · {{ p.area }}</template></p>
          </div>
        </li>
      </ul>

      <p v-if="failed" class="empty">Stedssøket svarer ikke akkurat nå.</p>
      <p v-else-if="query.trim().length >= 2 && !loading && !results.length" class="empty">
        Fant ingen steder som heter «{{ query }}».
      </p>
      <p class="source faint">Stedsnavn fra Kartverket</p>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(3, 7, 15, 0.6);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: calc(12px + env(safe-area-inset-top, 0px)) 12px 12px;
  animation: fade 0.2s ease;
}

.sheet {
  width: min(560px, 100%);
  max-height: calc(100dvh - 24px);
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: var(--radius);
  background: rgba(13, 22, 38, 0.96);
  border: 1px solid var(--border-strong);
  box-shadow: 0 30px 60px -20px rgba(0, 0, 0, 0.8);
  animation: drop 0.3s var(--ease);
}

.field {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 8px 0 14px;
  border-radius: 14px;
  background: var(--surface-strong);
  border: 1px solid var(--border-strong);
}

.field:focus-within { border-color: var(--accent); }
.icon { color: var(--text-muted); flex-shrink: 0; }

input {
  flex: 1;
  min-width: 0;
  padding: 14px 0;
  background: none;
  border: 0;
  outline: none;
  color: var(--text);
  font: inherit;
  font-size: 16px;
}

input::-webkit-search-cancel-button { display: none; }

.close {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  color: var(--text-muted);
}

.close:hover { background: var(--surface); }

.mine {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  color: var(--accent);
  font-weight: 500;
  text-align: left;
}

.mine:hover { background: var(--surface); }

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 12px;
  cursor: pointer;
}

li.active { background: var(--surface-strong); }
.pin { color: var(--text-faint); flex-shrink: 0; }
.name { font-weight: 500; }
.meta { font-size: 13px; color: var(--text-muted); }

.empty {
  padding: 12px 14px;
  color: var(--text-muted);
}

.source {
  font-size: 11px;
  padding: 4px 14px 2px;
}

.spin { animation: spin 1s linear infinite; color: var(--text-muted); }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes fade { from { opacity: 0; } }
@keyframes drop { from { opacity: 0; transform: translateY(-10px); } }
</style>
