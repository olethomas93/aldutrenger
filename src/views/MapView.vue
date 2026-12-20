<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref, watch } from "vue";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, LocateFixed, X } from "lucide-vue-next";
import { useLocation } from "@/composables/useLocation";
import AppLogo from "@/components/AppLogo.vue";
import { loadCabins, type Cabin } from "@/api/cabins";

const { coords, locate } = useLocation();
const container = ref<HTMLDivElement>();
let map: L.Map | undefined;
let marker: L.Marker | undefined;

const tiles = (layer: string) =>
  `https://cache.kartverket.no/v1/wmts/1.0.0/${layer}/default/webmercator/{z}/{y}/{x}.png`;
const KV = '&copy; <a href="https://www.kartverket.no/">Kartverket</a>';

const BASES = {
  dark: { name: "Mørk", layer: () => L.tileLayer(tiles("topograatone"), { maxZoom: 18, attribution: KV, className: "tiles-dark" }) },
  topo: { name: "Topo", layer: () => L.tileLayer(tiles("topo"), { maxZoom: 18, attribution: KV }) },
};

const wms = (url: string, layers: string, attribution: string, opacity = 0.85, className = "") =>
  L.tileLayer.wms(url, { layers, transparent: true, format: "image/png", attribution, opacity, className });

const OVERLAYS = {
  hike: {
    name: "Turstier",
    color: "#f87171",
    layer: () => wms("https://wms.geonorge.no/skwms1/wms.friluftsruter2", "Fotrute", KV, 1, "overlay-hike"),
  },
  ski: {
    name: "Skiløyper",
    color: "#60a5fa",
    layer: () => wms("https://wms.geonorge.no/skwms1/wms.friluftsruter2", "Skiloype", KV, 1, "overlay-ski"),
  },
  steep: {
    name: "Bratthet (snøskred)",
    color: "#f7931e",
    layer: () => wms("https://kart.nve.no/enterprise/services/Bratthet/MapServer/WMSServer", "Bratthet_snoskred", "NVE", 0.55),
  },
  waves: {
    name: "Bølgevarsel",
    color: "#22d3ee",
    layer: () => wms("https://geo.barentswatch.no/geoserver/bw/ows", "waveforecast_area_iso_latest", "BarentsWatch", 0.6),
  },
} as const;

type BaseKey = keyof typeof BASES;
type OverlayKey = keyof typeof OVERLAYS;

const base = ref<BaseKey>("dark");
const active = reactive<Record<OverlayKey, boolean>>({ hike: true, ski: false, steep: false, waves: false });
const panelOpen = ref(false);

const baseLayers = new Map<BaseKey, L.TileLayer>();
const overlayLayers = new Map<OverlayKey, L.TileLayer>();

function applyBase() {
  if (!map) return;
  baseLayers.forEach((l) => l.remove());
  if (!baseLayers.has(base.value)) baseLayers.set(base.value, BASES[base.value].layer());
  baseLayers.get(base.value)!.addTo(map).bringToBack();
}

function applyOverlays() {
  if (!map) return;
  for (const key of Object.keys(OVERLAYS) as OverlayKey[]) {
    if (active[key]) {
      if (!overlayLayers.has(key)) overlayLayers.set(key, OVERLAYS[key].layer());
      overlayLayers.get(key)!.addTo(map);
    } else {
      overlayLayers.get(key)?.remove();
    }
  }
}

// ---------- Cabins (OpenStreetMap) ----------
const MIN_CABIN_ZOOM = 8;
const showCabins = ref(true);
const cabinState = ref<"idle" | "zoom" | "loading" | "error">("idle");
const cabinLayer = L.layerGroup();
const cabinMarkers = new Map<string, L.Marker>();
let cabinTimer: number | undefined;

const HOUSE =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9v11h13V9"/></svg>';

const cabinIcon = (c: Cabin) =>
  L.divIcon({
    className: `cabin${c.dnt ? " dnt" : ""}${c.staffed ? " staffed" : ""}`,
    html: HOUSE,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -12],
  });

/** Built with textContent: names come from OpenStreetMap. */
function cabinCard(c: Cabin): HTMLElement {
  const el = document.createElement("div");
  el.className = "cabin-card";
  const add = (tag: string, cls: string, text: string) => {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text;
    el.appendChild(n);
    return n;
  };
  add("p", "cabin-type", `${c.dnt ? "DNT · " : ""}${c.staffed ? "Turisthytte" : "Hytte"}`);
  add("h3", "cabin-name", c.name);
  const facts = [c.ele !== undefined ? `${c.ele} moh.` : "", c.beds ? `${c.beds} senger` : "", c.operator ?? ""];
  if (facts.some(Boolean)) add("p", "cabin-facts", facts.filter(Boolean).join(" · "));
  if (c.url) {
    const a = add("a", "cabin-link", c.url.includes("ut.no") ? "Se hytta på ut.no →" : "Nettside →") as HTMLAnchorElement;
    a.href = c.url;
    a.target = "_blank";
    a.rel = "noopener";
  }
  return el;
}

/** Keeps markers only for huts near the current view, so the DOM stays small on mobile. */
async function renderCabins() {
  if (!map || !showCabins.value) return;
  if (map.getZoom() < MIN_CABIN_ZOOM) {
    cabinLayer.clearLayers();
    cabinMarkers.clear();
    cabinState.value = "zoom";
    return;
  }
  let cabins: Cabin[];
  try {
    if (cabinMarkers.size === 0) cabinState.value = "loading";
    cabins = await loadCabins();
  } catch {
    cabinState.value = "error";
    return;
  }
  const area = map.getBounds().pad(0.3);
  for (const c of cabins) {
    const inside = area.contains([c.lat, c.lon]);
    const existing = cabinMarkers.get(c.key);
    if (inside && !existing) {
      const m = L.marker([c.lat, c.lon], {
        icon: cabinIcon(c),
        title: c.name,
        riseOnHover: true,
        // Main huts on top of nearby sheds and shelters.
        zIndexOffset: (c.dnt ? 1000 : 0) + (c.staffed ? 500 : 0),
      }).bindPopup(
        () => cabinCard(c),
        { className: "glass-popup", maxWidth: 260 },
      );
      cabinMarkers.set(c.key, m);
      cabinLayer.addLayer(m);
    } else if (!inside && existing && !existing.isPopupOpen()) {
      cabinLayer.removeLayer(existing);
      cabinMarkers.delete(c.key);
    }
  }
  cabinState.value = "idle";
}

const scheduleCabins = () => {
  clearTimeout(cabinTimer);
  cabinTimer = window.setTimeout(renderCabins, 150);
};

watch(showCabins, (on) => {
  if (!map) return;
  if (on) {
    cabinLayer.addTo(map);
    renderCabins();
  } else {
    cabinLayer.remove();
    cabinState.value = "idle";
  }
});

const youIcon = L.divIcon({ className: "you", html: "<span></span>", iconSize: [22, 22] });

function placeMarker(center = false) {
  if (!map || !coords.value) return;
  const ll: L.LatLngTuple = [coords.value.lat, coords.value.lon];
  if (!marker) marker = L.marker(ll, { icon: youIcon, keyboard: false }).addTo(map).bindTooltip("Du er her");
  else marker.setLatLng(ll);
  if (center) map.flyTo(ll, Math.max(map.getZoom(), 12), { duration: 0.8 });
}

async function recenter() {
  await locate(true);
  placeMarker(true);
}

onMounted(() => {
  const start: L.LatLngTuple = coords.value ? [coords.value.lat, coords.value.lon] : [62.47, 6.15];
  map = L.map(container.value!, { zoomControl: false, attributionControl: true }).setView(start, 11);
  L.control.zoom({ position: "bottomright" }).addTo(map);
  map.attributionControl.addAttribution('Hytter &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  applyBase();
  applyOverlays();
  placeMarker();
  if (showCabins.value) cabinLayer.addTo(map);
  map.on("moveend", scheduleCabins);
  renderCabins();
});

onUnmounted(() => {
  clearTimeout(cabinTimer);
  map?.remove();
});

watch(base, applyBase);
watch(active, applyOverlays);
watch(coords, (n, o) => placeMarker(!o && Boolean(n)));
</script>

<template>
  <div class="map-view">
    <div ref="container" class="map" :class="{ 'is-dark': base === 'dark' }" />

    <div class="top">
      <RouterLink to="/" class="glass brand" aria-label="Til forsiden">
        <AppLogo :size="28" />
      </RouterLink>
      <div class="actions">
        <button class="glass icon-btn" aria-label="Vis min posisjon" @click="recenter">
          <LocateFixed :size="20" />
        </button>
        <button
          class="glass icon-btn"
          :aria-expanded="panelOpen"
          aria-controls="layer-panel"
          aria-label="Kartlag"
          @click="panelOpen = !panelOpen"
        >
          <component :is="panelOpen ? X : Layers" :size="20" />
        </button>
      </div>
    </div>

    <Transition name="panel">
      <p v-if="showCabins && cabinState !== 'idle'" class="glass status" role="status">
        <template v-if="cabinState === 'zoom'">Zoom inn for å se hytter</template>
        <template v-else-if="cabinState === 'loading'">Henter hytter …</template>
        <template v-else>Kunne ikke hente hytter</template>
      </p>
    </Transition>

    <Transition name="panel">
      <aside v-if="panelOpen" id="layer-panel" class="glass panel">
        <h2 class="section-title">Bakgrunn</h2>
        <div class="segmented">
          <button
            v-for="(b, key) in BASES"
            :key="key"
            :aria-pressed="base === key"
            @click="base = key"
          >
            {{ b.name }}
          </button>
        </div>
        <h2 class="section-title">Kartlag</h2>
        <label class="toggle">
          <span class="swatch" style="background: #ef4444" />
          <span>Hytter <small class="faint">(rød = DNT)</small></span>
          <input v-model="showCabins" type="checkbox" />
          <span class="switch" aria-hidden="true" />
        </label>
        <label v-for="(o, key) in OVERLAYS" :key="key" class="toggle">
          <span class="swatch" :style="{ background: o.color }" />
          <span>{{ o.name }}</span>
          <input v-model="active[key]" type="checkbox" />
          <span class="switch" aria-hidden="true" />
        </label>
      </aside>
    </Transition>
  </div>
</template>

<style scoped>
.map-view {
  position: fixed;
  inset: 0;
}

.map {
  position: absolute;
  inset: 0;
  background: var(--bg);
}

.top {
  position: absolute;
  z-index: 500;
  top: calc(12px + env(safe-area-inset-top, 0px));
  left: 12px;
  right: 12px;
  display: flex;
  justify-content: space-between;
  pointer-events: none;
}

.top > * { pointer-events: auto; }

.glass {
  background: rgba(13, 22, 38, 0.75);
  border: 1px solid var(--border-strong);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  box-shadow: 0 12px 30px -10px rgba(0, 0, 0, 0.6);
}

.brand {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 16px;
}

.actions {
  display: flex;
  gap: 8px;
}

.icon-btn {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 16px;
  color: var(--text);
  transition: transform 0.2s;
}

.icon-btn:active { transform: scale(0.94); }

.status {
  position: absolute;
  z-index: 500;
  top: calc(20px + env(safe-area-inset-top, 0px));
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  padding: 8px 14px;
  border-radius: 999px;
  font-size: 13px;
  color: var(--text-muted);
  white-space: nowrap;
}

.panel {
  position: absolute;
  z-index: 600;
  top: calc(72px + env(safe-area-inset-top, 0px));
  right: 12px;
  width: min(300px, calc(100vw - 24px));
  padding: 16px;
  border-radius: var(--radius);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel .section-title { padding: 0; }

.toggle {
  display: grid;
  grid-template-columns: 10px 1fr auto;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-size: 14px;
}

.swatch {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.toggle input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.switch {
  position: relative;
  width: 38px;
  height: 22px;
  border-radius: 999px;
  background: var(--surface-strong);
  border: 1px solid var(--border-strong);
  transition: background 0.25s var(--ease);
}

.switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--text-muted);
  transition: transform 0.25s var(--ease), background 0.25s;
}

.toggle input:checked + .switch { background: rgba(94, 234, 212, 0.3); }
.toggle input:checked + .switch::after { transform: translateX(16px); background: var(--accent); }
.toggle input:focus-visible + .switch { outline: 2px solid var(--accent); outline-offset: 2px; }

.panel-enter-active,
.panel-leave-active { transition: opacity 0.2s, transform 0.3s var(--ease); }
.panel-enter-from,
.panel-leave-to { opacity: 0; transform: translateY(-8px) scale(0.98); }
</style>

<style>
/* Leaflet overrides (global – Leaflet renders outside Vue's scope) */
.tiles-dark {
  filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) saturate(0.6);
}

/* Route lines are thin and dark; lift them so they read on the dark base map. */
.is-dark .overlay-ski {
  filter: brightness(2.6) saturate(1.4) drop-shadow(0 0 1.5px rgba(96, 165, 250, 0.9));
}

.is-dark .overlay-hike {
  filter: brightness(1.3) saturate(1.2) drop-shadow(0 0 1.5px rgba(248, 113, 113, 0.8));
}

.leaflet-container {
  font-family: var(--font-sans);
  background: var(--bg);
}

.leaflet-bottom.leaflet-right {
  bottom: calc(var(--nav-height) + var(--safe-bottom) + 16px);
}

.leaflet-control-zoom.leaflet-bar {
  border: 1px solid var(--border-strong);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 12px 30px -10px rgba(0, 0, 0, 0.6);
}

.leaflet-control-zoom a {
  width: 40px !important;
  height: 40px !important;
  line-height: 40px !important;
  background: rgba(13, 22, 38, 0.8) !important;
  color: var(--text) !important;
  border-color: var(--border) !important;
  backdrop-filter: blur(20px);
}

.leaflet-control-attribution {
  background: rgba(7, 13, 24, 0.6) !important;
  color: var(--text-faint) !important;
  border-radius: 8px 0 0 0;
}

.leaflet-control-attribution a { color: var(--text-muted) !important; }

.leaflet-tooltip {
  background: rgba(13, 22, 38, 0.92);
  border: 1px solid var(--border-strong);
  color: var(--text);
  border-radius: 10px;
  box-shadow: none;
}

/* Cabin markers */
.cabin {
  display: grid !important;
  place-items: center;
  border-radius: 50%;
  background: rgba(13, 22, 38, 0.85);
  border: 2px solid #94a3b8;
  color: #cbd5e1;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
  transition: transform 0.2s var(--ease);
}

.cabin:hover { transform: scale(1.15); }
.cabin.dnt { border-color: #ef4444; color: #fca5a5; }
.cabin.staffed { background: #64748b; color: #fff; }
.cabin.dnt.staffed { background: #ef4444; color: #fff; }

.glass-popup .leaflet-popup-content-wrapper {
  background: rgba(13, 22, 38, 0.94);
  color: var(--text);
  border: 1px solid var(--border-strong);
  border-radius: 16px;
  box-shadow: 0 16px 36px -10px rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(20px);
}

.glass-popup .leaflet-popup-tip { background: rgba(13, 22, 38, 0.94); }
.glass-popup .leaflet-popup-content { margin: 14px 16px; }
.glass-popup a.leaflet-popup-close-button { color: var(--text-muted); }

.cabin-card { display: flex; flex-direction: column; gap: 4px; min-width: 180px; }
.cabin-type { margin: 0 !important; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); }
.cabin-name { font-size: 17px; margin: 0; }
.cabin-facts { margin: 0 !important; font-size: 13px; color: var(--text-muted); }
.cabin-link { margin-top: 6px; font-weight: 500; color: var(--accent) !important; }

.you span {
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  background: var(--accent);
  border: 3px solid #fff;
  box-shadow: 0 0 0 0 var(--accent-glow);
  animation: pulse 2s infinite;
}
</style>
