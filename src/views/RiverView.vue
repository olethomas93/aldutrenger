<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ArrowLeft, ExternalLink, Camera } from "lucide-vue-next";
import { fetchCatches, fetchRiver, type Catch, type River } from "@/api/salmon";
import { errorMessage } from "@/utils/format";
import StateBlock from "@/components/StateBlock.vue";

const route = useRoute();
const id = computed(() => Number(route.params.id));

const thisYear = new Date().getFullYear();
const years = [thisYear, thisYear - 1, thisYear - 2];
const year = ref(thisYear);

const river = ref<River | null>(null);
const catches = ref<Catch[] | null>(null);
const error = ref<string | null>(null);
const loading = ref(true);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const [r, c] = await Promise.all([river.value ?? fetchRiver(id.value), fetchCatches(id.value, year.value)]);
    river.value = r;
    catches.value = c;
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

watch([id, year], load, { immediate: true });

const summary = computed(() => {
  const c = catches.value ?? [];
  const bySpecies = new Map<string, { count: number; kg: number; biggest: number }>();
  for (const x of c) {
    const s = bySpecies.get(x.species) ?? { count: 0, kg: 0, biggest: 0 };
    s.count++;
    s.kg += x.kg;
    s.biggest = Math.max(s.biggest, x.kg);
    bySpecies.set(x.species, s);
  }
  return [...bySpecies.entries()].sort((a, b) => b[1].count - a[1].count);
});

// Catches per week, single series.
const weeks = computed(() => {
  const c = catches.value ?? [];
  if (!c.length) return [];
  const counts = new Map<number, number>();
  for (const x of c) counts.set(x.week, (counts.get(x.week) ?? 0) + 1);
  const ws = [...counts.keys()];
  const out: { week: number; count: number }[] = [];
  for (let w = Math.min(...ws); w <= Math.max(...ws); w++) out.push({ week: w, count: counts.get(w) ?? 0 });
  return out;
});
const maxWeek = computed(() => Math.max(1, ...weeks.value.map((w) => w.count)));
const hover = ref<{ week: number; count: number } | null>(null);

const showAll = ref(false);
const list = computed(() => (showAll.value ? catches.value : catches.value?.slice(0, 25)) ?? []);
const fmtDate = (d: Date) => d.toLocaleDateString("nb-NO", { day: "numeric", month: "short" });
const kg = (n: number) => n.toLocaleString("nb-NO", { maximumFractionDigits: 1 });
</script>

<template>
  <div class="page">
    <RouterLink to="/sea" class="back"><ArrowLeft :size="16" /> Hav</RouterLink>

    <header class="page-title rise">
      <span class="eyebrow">Laksefiske</span>
      <h1>{{ river?.name ?? "Elv" }}</h1>
      <p>Fangstrapporter fra Laksebørsen</p>
    </header>

    <div class="segmented rise" style="--i: 1" role="group" aria-label="Velg sesong">
      <button v-for="y in years" :key="y" :aria-pressed="year === y" @click="year = y">{{ y }}</button>
    </div>

    <StateBlock v-if="!catches" :loading="loading" :error="error" :height="260" @retry="load" />

    <template v-else>
      <p v-if="!catches.length" class="card muted">Ingen fangster rapportert i {{ year }}.</p>

      <template v-else>
        <div class="stats rise" style="--i: 2">
          <div v-for="[name, s] in summary" :key="name" class="card stat">
            <p class="muted small">{{ name }}</p>
            <p class="num big">{{ s.count }}</p>
            <p class="faint small">{{ kg(s.kg) }} kg · største {{ kg(s.biggest) }} kg</p>
          </div>
        </div>

        <section class="card rise" style="--i: 3">
          <h2 class="section-title">Fangster per uke</h2>
          <div class="weeks" @mouseleave="hover = null">
            <div
              v-for="w in weeks"
              :key="w.week"
              class="col"
              tabindex="0"
              :aria-label="`Uke ${w.week}: ${w.count} fangster`"
              @mouseenter="hover = w"
              @focus="hover = w"
              @blur="hover = null"
            >
              <div class="bar" :class="{ on: hover === w }" :style="{ height: `${(w.count / maxWeek) * 100}%` }" />
            </div>
          </div>
          <div class="axis">
            <span>Uke {{ weeks[0]?.week }}</span>
            <span v-if="hover" class="readout">Uke {{ hover.week }}: <strong>{{ hover.count }}</strong></span>
            <span>Uke {{ weeks.at(-1)?.week }}</span>
          </div>
        </section>

        <section class="rise" style="--i: 4">
          <h2 class="section-title">Fangster {{ year }}</h2>
          <table class="card table">
            <thead>
              <tr><th>Dato</th><th>Art</th><th class="right">Vekt</th><th>Redskap</th><th class="hide-sm">Sone</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="(c, i) in list" :key="i">
                <td class="muted">{{ fmtDate(c.date) }}</td>
                <td>{{ c.species }}<span v-if="c.farmed" class="tag" title="Rømt oppdrettsfisk">oppdrett</span></td>
                <td class="right num tabular">{{ kg(c.kg) }} kg</td>
                <td class="muted">{{ c.gear }}</td>
                <td class="muted hide-sm">{{ c.zone }}</td>
                <td>
                  <a v-if="c.photo" :href="c.photo" target="_blank" rel="noopener" aria-label="Se bilde av fangsten">
                    <Camera :size="15" />
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
          <button v-if="catches.length > 25 && !showAll" class="btn more" @click="showAll = true">
            Vis alle {{ catches.length }}
          </button>
        </section>
      </template>

      <a v-if="river?.url" class="btn source" :href="river.url" target="_blank" rel="noopener">
        Kjøp fiskekort på inatur <ExternalLink :size="14" />
      </a>
    </template>
  </div>
</template>

<style scoped>
.back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-muted);
  font-size: 14px;
  padding: 4px;
  align-self: flex-start;
}

.back:hover { color: var(--accent); }

.stats {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
}

.stat { padding: 16px; }
.small { font-size: 12px; }
.big { font-size: 34px; line-height: 1.1; margin: 4px 0; }

.weeks {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 140px;
  margin-top: 12px;
}

.col {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: flex-end;
  cursor: default;
}

.col:focus { outline: none; }
.col:focus-visible .bar { outline: 1.5px solid var(--text); }

.bar {
  width: 100%;
  max-width: 24px;
  margin: 0 auto;
  min-height: 2px;
  border-radius: 4px 4px 0 0;
  background: var(--sea);
  transition: filter 0.15s;
}

.bar.on { filter: brightness(1.3); }

.axis {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 11px;
  color: var(--text-faint);
}

.readout { color: var(--text); font-size: 12px; }

.table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  padding: 4px 16px;
  font-size: 14px;
}

.table th {
  text-align: left;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-faint);
  padding: 10px 6px 8px 0;
}

.table td {
  padding: 10px 6px 10px 0;
  border-top: 1px solid var(--border);
}

.table a { color: var(--accent); }
.right { text-align: right; }

.tag {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 11px;
  background: rgba(245, 185, 95, 0.15);
  color: var(--warm);
}

.more { margin: 12px auto 0; display: flex; }
.source { align-self: center; }

@media (max-width: 480px) {
  .hide-sm { display: none; }
}
</style>
