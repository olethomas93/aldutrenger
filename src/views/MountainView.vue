<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronDown, ExternalLink } from "lucide-vue-next";
import { useLiveData } from "@/composables/useLiveData";
import { getAvalanche } from "@/api";
import { relativeDay } from "@/utils/format";
import StateBlock from "@/components/StateBlock.vue";
import DangerBadge from "@/components/DangerBadge.vue";
import ExpositionRose from "@/components/ExpositionRose.vue";
import WebCams from "@/components/WebCams.vue";
import ObservationList from "@/components/ObservationList.vue";

const { data, error, loading, reload } = useLiveData(getAvalanche, 15 * 60_000);

const selected = ref(0);
const warning = computed(() => data.value?.[selected.value]);
</script>

<template>
  <div class="page">
    <header class="page-title rise">
      <span class="eyebrow">Fjell</span>
      <h1>Skredvarsel</h1>
      <p>{{ warning?.region ?? "Snøskredvarsel" }} · Varsom / NVE</p>
    </header>

    <StateBlock v-if="!data" :loading="loading" :error="error" :height="280" @retry="reload" />

    <template v-else-if="warning">
      <div class="segmented rise" style="--i: 1" role="group" aria-label="Velg dag">
        <button
          v-for="(w, i) in data"
          :key="w.date.toISOString()"
          :aria-pressed="selected === i"
          @click="selected = i"
        >
          <span class="dot" :class="`l${w.level}`" />
          {{ relativeDay(w.date) }}
        </button>
      </div>

      <section :key="selected" class="card warning rise" :class="`glow-${warning.level}`" style="--i: 2">
        <div class="level">
          <DangerBadge :level="warning.level" :size="64" />
          <div>
            <p class="muted small">Faregrad</p>
            <p class="level-name num">{{ warning.levelName }}</p>
          </div>
        </div>

        <p class="main-text">{{ warning.mainText }}</p>

        <div v-if="warning.problems.length" class="problems">
          <h2 class="section-title">Skredproblem</h2>
          <article v-for="p in warning.problems" :key="p.type" class="problem">
            <ExpositionRose :expositions="p.expositions" :size="72" />
            <div>
              <h3>{{ p.type }}</h3>
              <p class="muted small">{{ p.cause }}<template v-if="p.height"> · over {{ p.height }} moh.</template></p>
              <p class="small">{{ p.description }}</p>
            </div>
          </article>
        </div>

        <details v-if="warning.danger || warning.snowSurface" class="more">
          <summary>Les hele vurderingen <ChevronDown :size="16" /></summary>
          <h3>Skredfarevurdering</h3>
          <p>{{ warning.danger }}</p>
          <template v-if="warning.snowSurface">
            <h3>Snødekket</h3>
            <p>{{ warning.snowSurface }}</p>
          </template>
        </details>

        <a class="btn source" href="https://www.varsom.no/snoskred" target="_blank" rel="noopener">
          Åpne Varsom <ExternalLink :size="14" />
        </a>
      </section>
    </template>

    <ObservationList class="rise" style="--i: 3" />

    <section class="rise" style="--i: 4">
      <h2 class="section-title">Webkamera i nærheten</h2>
      <WebCams style="margin-top: 10px" />
    </section>
  </div>
</template>

<style scoped>
.segmented button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #475569;
}
.dot.l1 { background: #56b74b; }
.dot.l2 { background: #ffd11a; }
.dot.l3 { background: #f7931e; }
.dot.l4 { background: #e3311b; }
.dot.l5 { background: #111; box-shadow: 0 0 0 1px #e3311b; }

.warning {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  overflow: hidden;
}

.warning::before {
  content: "";
  position: absolute;
  inset: -40% -20% auto auto;
  width: 320px;
  height: 320px;
  background: radial-gradient(circle, var(--glow, transparent), transparent 65%);
  opacity: 0.35;
  pointer-events: none;
}

.glow-1 { --glow: #56b74b; }
.glow-2 { --glow: #ffd11a; }
.glow-3 { --glow: #f7931e; }
.glow-4, .glow-5 { --glow: #e3311b; }

.level {
  display: flex;
  align-items: center;
  gap: 16px;
}

.level-name { font-size: 30px; line-height: 1.1; }
.small { font-size: 13px; }

.main-text {
  font-size: 17px;
  line-height: 1.55;
}

.problems {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.problem {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  padding: 14px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.problem svg { flex-shrink: 0; }

.problem h3 {
  font-size: 16px;
  margin-bottom: 2px;
}

.problem .small:last-child { margin-top: 6px; }

.more {
  border-top: 1px solid var(--border);
  padding-top: 14px;
}

.more summary {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-weight: 500;
  color: var(--accent);
  list-style: none;
}

.more summary::-webkit-details-marker { display: none; }
.more summary svg { transition: transform 0.3s var(--ease); }
.more[open] summary svg { transform: rotate(180deg); }

.more h3 {
  font-size: 14px;
  margin: 16px 0 4px;
  color: var(--text-muted);
}

.more p {
  color: var(--text-muted);
  white-space: pre-line;
}

.source { align-self: flex-start; }
</style>
