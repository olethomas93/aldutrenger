<script setup lang="ts">
import { computed, ref } from "vue";
import { MapPin, LoaderCircle, Search } from "lucide-vue-next";
import AppLogo from "./AppLogo.vue";
import PlaceSearch from "./PlaceSearch.vue";
import { useLocation } from "@/composables/useLocation";

const { placeName, status, error } = useLocation();
const searching = ref(false);

const label = computed(() => {
  if (status.value === "locating") return "Finner posisjon …";
  return placeName.value || "Din posisjon";
});
</script>

<template>
  <header class="header">
    <RouterLink to="/" class="brand" aria-label="FriLiv – til forsiden">
      <AppLogo :size="34" />
      <span class="wordmark">FriLiv</span>
    </RouterLink>

    <button
      class="pill location"
      :class="{ warn: status === 'fallback' }"
      :title="error ?? 'Bytt sted'"
      aria-haspopup="dialog"
      @click="searching = true"
    >
      <LoaderCircle v-if="status === 'locating'" :size="14" class="spin" />
      <Search v-else-if="status === 'chosen'" :size="14" />
      <MapPin v-else :size="14" />
      <span>{{ label }}</span>
    </button>
  </header>

  <Teleport to="body">
    <PlaceSearch v-if="searching" @close="searching = false" />
  </Teleport>
</template>

<style scoped>
.header {
  position: sticky;
  top: 0;
  z-index: 50;
  height: var(--header-height);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: env(safe-area-inset-top, 0px) max(20px, calc((100% - 1080px) / 2 + 20px)) 0;
}

.header::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(180deg, rgba(7, 13, 24, 0.85), rgba(7, 13, 24, 0));
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  mask-image: linear-gradient(180deg, #000 60%, transparent);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.wordmark {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.location {
  max-width: 55vw;
  color: var(--text);
  transition: border-color 0.2s;
}

.location span {
  overflow: hidden;
  text-overflow: ellipsis;
}

.location svg { color: var(--accent); flex-shrink: 0; }
.location.warn svg { color: var(--warm); }
.location:hover { border-color: var(--border-strong); }

.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
