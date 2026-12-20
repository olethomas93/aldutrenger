<script setup lang="ts">
import { computed, ref } from "vue";
import { Image as ImageIcon, ChevronRight } from "lucide-vue-next";
import { useLiveData } from "@/composables/useLiveData";
import { getObservations } from "@/api";
import { HAZARDS } from "@/api/regobs";
import { formatTime, relativeDay } from "@/utils/format";
import ObservationSheet from "./ObservationSheet.vue";

const { data, error, loading } = useLiveData(getObservations, 10 * 60_000);
const open = ref<number | null>(null);
const showAll = ref(false);

const list = computed(() => (showAll.value ? data.value : data.value?.slice(0, 6)) ?? []);
</script>

<template>
  <section>
    <h2 class="section-title">
      Observasjoner i nærheten
      <span class="faint count">siste 7 dager · regObs</span>
    </h2>

    <div v-if="loading && !data" class="skeleton" style="height: 180px; margin-top: 10px" />
    <p v-else-if="error" class="card muted" style="margin-top: 10px">{{ error }}</p>
    <p v-else-if="!data?.length" class="card muted" style="margin-top: 10px">
      Ingen observasjoner innen 40 km den siste uka.
    </p>

    <ul v-else class="list">
      <li v-for="o in list" :key="o.id">
        <button class="card card--interactive obs" @click="open = o.id">
          <div class="thumb">
            <img v-if="o.thumbnail" :src="o.thumbnail" alt="" loading="lazy" />
            <ImageIcon v-else :size="20" />
            <span v-if="o.images > 1" class="count-badge">{{ o.images }}</span>
          </div>
          <div class="text">
            <p class="meta">
              <span class="hazard" :class="`h${o.hazard}`">{{ HAZARDS[o.hazard] }}</span>
              {{ relativeDay(o.time) }} {{ formatTime(o.time) }}
            </p>
            <p class="title">{{ o.title }}</p>
            <p class="forms">{{ o.forms.join(" · ") }}</p>
          </div>
          <ChevronRight :size="18" class="chev" />
        </button>
      </li>
    </ul>

    <button v-if="data && data.length > 6 && !showAll" class="btn more" @click="showAll = true">
      Vis alle {{ data.length }}
    </button>

    <Teleport to="body">
      <ObservationSheet v-if="open !== null" :id="open" @close="open = null" />
    </Teleport>
  </section>
</template>

<style scoped>
.count {
  text-transform: none;
  letter-spacing: 0;
  font-weight: 400;
}

.list {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
}

.obs {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px;
  text-align: left;
}

.thumb {
  position: relative;
  flex-shrink: 0;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: var(--surface-strong);
  color: var(--text-faint);
}

.thumb img { width: 100%; height: 100%; object-fit: cover; }

.count-badge {
  position: absolute;
  right: 4px;
  bottom: 4px;
  padding: 0 5px;
  border-radius: 6px;
  font-size: 11px;
  background: rgba(7, 13, 24, 0.75);
}

.text { min-width: 0; flex: 1; }

.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-muted);
}

.hazard {
  padding: 1px 7px;
  border-radius: 6px;
  font-weight: 600;
  font-size: 11px;
  background: var(--surface-strong);
}

.hazard.h10 { color: #bae6fd; }
.hazard.h70 { color: #a5f3fc; }
.hazard.h60 { color: #93c5fd; }
.hazard.h20 { color: #fcd34d; }

.title {
  font-weight: 600;
  margin: 2px 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.forms {
  font-size: 12px;
  color: var(--text-faint);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chev { color: var(--text-faint); flex-shrink: 0; }
.more { margin: 12px auto 0; display: flex; }
</style>
