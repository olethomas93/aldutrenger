<script setup lang="ts">
import { computed, ref } from "vue";
import { Fish, ChevronRight } from "lucide-vue-next";
import { useLiveData } from "@/composables/useLiveData";
import { getSalmon } from "@/api";
import { relativeDay } from "@/utils/format";

const { data, error, loading } = useLiveData(getSalmon);
const showAll = ref(false);
const rivers = computed(() => (showAll.value ? data.value?.rivers : data.value?.rivers.slice(0, 8)) ?? []);

const dateLabel = (d: Date) =>
  Date.now() - d.getTime() < 7 * 86400_000
    ? relativeDay(d)
    : d.toLocaleDateString("nb-NO", { day: "numeric", month: "short" });
</script>

<template>
  <section class="salmon">
    <h2 class="section-title">Laksefiske <span class="faint src">Laksebørsen · inatur</span></h2>

    <div v-if="loading && !data" class="skeleton" style="height: 200px" />
    <p v-else-if="error" class="card muted">{{ error }}</p>

    <template v-else-if="data">
      <div class="card">
        <h3 class="sub">Elver i {{ data.county.name }}</h3>
        <p v-if="!data.rivers.length" class="muted">Ingen elver i {{ data.county.name }} rapporterer til Laksebørsen.</p>
        <ul v-else class="rivers">
          <li v-for="r in rivers" :key="r.id">
            <RouterLink :to="`/sea/river/${r.id}`" class="river">
              <Fish :size="16" class="fish" />
              <span>{{ r.name }}</span>
              <ChevronRight :size="16" class="chev" />
            </RouterLink>
          </li>
        </ul>
        <button v-if="data.rivers.length > 8 && !showAll" class="btn more" @click="showAll = true">
          Vis alle {{ data.rivers.length }} elver
        </button>
      </div>

      <div v-if="data.latest.length" class="card">
        <h3 class="sub">Siste fangster i Norge</h3>
        <ul class="catches">
          <li v-for="(c, i) in data.latest" :key="i">
            <span class="species">{{ c.species }}</span>
            <span class="where">{{ c.river }}</span>
            <span class="kg num tabular">{{ c.kg.toLocaleString("nb-NO") }} kg</span>
            <span class="when faint">{{ dateLabel(c.date) }}</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.salmon {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.src { text-transform: none; letter-spacing: 0; font-weight: 400; }
.sub { font-size: 16px; margin-bottom: 8px; }

.rivers, .catches {
  list-style: none;
  margin: 0;
  padding: 0;
}

.river {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 2px;
  border-top: 1px solid var(--border);
  transition: color 0.2s;
}

li:first-child .river { border-top: 0; }
.river:hover { color: var(--accent); }
.fish { color: var(--sea); flex-shrink: 0; }
.river span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chev { color: var(--text-faint); }

.more { margin-top: 10px; }

.catches li {
  display: grid;
  grid-template-columns: 82px 1fr auto auto;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-top: 1px solid var(--border);
  font-size: 14px;
}

.catches li:first-child { border-top: 0; }
.species { font-weight: 600; }
.where { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-muted); }
.when { font-size: 12px; min-width: 54px; text-align: right; }
</style>
