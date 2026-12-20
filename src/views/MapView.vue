<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Download, Layers, LocateFixed, Trash2, X } from "lucide-vue-next";
import { useLocation } from "@/composables/useLocation";
import AppLogo from "@/components/AppLogo.vue";
import ObservationSheet from "@/components/ObservationSheet.vue";
import { loadCabins, type Cabin } from "@/api/cabins";
import { fetchObservations, HAZARDS, type Observation } from "@/api/regobs";
import { fetchWindGrid } from "@/api/wind";
import { fetchOvation, type OvationGrid } from "@/api/aurora";
import { loadVelocity } from "@/utils/velocity";

const { coords, locate } = useLocation();
const container = ref<HTMLDivElement>();
let map: L.Map | undefined;
let marker: L.Marker | undefined;

// ---------- Base maps ----------
const tiles = (layer: string) =>
  `https://cache.kartverket.no/v1/wmts/1.0.0/${layer}/default/webmercator/{z}/{y}/{x}.png`;
const KV = '&copy; <a href="https://www.kartverket.no/">Kartverket</a>';
const kvLayer = (layer: string, className = "") =>
  // crossOrigin lets the service worker store the tiles for offline use.
  L.tileLayer(tiles(layer), { maxZoom: 18, attribution: KV, className, crossOrigin: true });

const BASES = {
  dark: { name: "Mørk", tiles: "topograatone", layer: () => kvLayer("topograatone", "tiles-dark") },
  topo: { name: "Topo", tiles: "topo", layer: () => kvLayer("topo") },
  sea: { name: "Sjøkart", tiles: "sjokartraster", layer: () => kvLayer("sjokartraster") },
  sat: {
    name: "Satellitt",
    tiles: null,
    layer: () =>
      L.tileLayer.wms("https://wms.geonorge.no/skwms1/wms.sentinel2", {
        layers: "sentinel2",
        format: "image/jpeg",
        maxZoom: 18,
        attribution: "Sentinel-2 &copy; Copernicus / Geonorge",
      }),
  },
} as const;

// ---------- WMS overlays ----------
const wms = (url: string, layers: string, attribution: string, opacity = 0.85, className = "", minZoom = 0) =>
  L.tileLayer.wms(url, { layers, transparent: true, format: "image/png", attribution, opacity, className, minZoom });

const BW = "https://geo.barentswatch.no/geoserver/bw/ows";
const OVERLAYS = {
  hike: {
    name: "Turstier",
    group: "tur",
    color: "#f87171",
    layer: () => wms("https://wms.geonorge.no/skwms1/wms.friluftsruter2", "Fotrute", KV, 1, "overlay-hike"),
  },
  ski: {
    name: "Skiløyper",
    group: "tur",
    color: "#60a5fa",
    layer: () => wms("https://wms.geonorge.no/skwms1/wms.friluftsruter2", "Skiloype", KV, 1, "overlay-ski"),
  },
  steep: {
    name: "Bratthet (snøskred)",
    group: "tur",
    color: "#f7931e",
    layer: () => wms("https://kart.nve.no/enterprise/services/Bratthet/MapServer/WMSServer", "Bratthet_snoskred", "NVE", 0.55),
  },
  depth: {
    name: "Dybde",
    hint: "zoom inn",
    group: "hav",
    color: "#3b82f6",
    layer: () => wms("https://wms.geonorge.no/skwms1/wms.dybdedata2", "Dybdelag", KV, 0.7, "", 10),
  },
  waves: {
    name: "Bølgevarsel",
    group: "hav",
    color: "#22d3ee",
    layer: () => wms(BW, "waveforecast_area_iso_latest", "BarentsWatch", 0.6),
  },
  xsea: {
    name: "Krysssjø",
    group: "hav",
    color: "#fb923c",
    layer: () => wms(BW, "waveforecast_xseas_area_latest", "BarentsWatch", 0.9, "overlay-xsea"),
  },
  ice: {
    name: "Iskart",
    hint: "Svalbard",
    group: "hav",
    color: "#e2e8f0",
    layer: () => wms(BW, "icechart_latest", "BarentsWatch / MET", 0.65),
  },
  salmon: {
    name: "Lakseelver",
    group: "hav",
    color: "#a78bfa",
    layer: () =>
      wms(
        "https://kart.miljodirektoratet.no/arcgis/services/anadrome_laksefisk/MapServer/WMSServer",
        "anadrome_strekninger_lin",
        "Miljødirektoratet",
        1,
        "overlay-salmon",
      ),
  },
} as const;

type BaseKey = keyof typeof BASES;
type OverlayKey = keyof typeof OVERLAYS;

const base = ref<BaseKey>("dark");
const active = reactive<Record<OverlayKey, boolean>>({
  hike: true,
  ski: false,
  steep: false,
  depth: false,
  waves: false,
  xsea: false,
  ice: false,
  salmon: false,
});
const panelOpen = ref(false);
const overlaysIn = (group: string) =>
  (Object.keys(OVERLAYS) as OverlayKey[]).filter((k) => OVERLAYS[k].group === group);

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

const viewBox = (pad = 0) => {
  const b = map!.getBounds().pad(pad);
  return { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() };
};

/** Popup content built with textContent: names come from open data. */
function card(type: string, name: string, facts: string[], link?: { href: string; text: string }): HTMLElement {
  const el = document.createElement("div");
  el.className = "cabin-card";
  const add = (tag: string, cls: string, text: string) => {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text;
    el.appendChild(n);
    return n;
  };
  add("p", "cabin-type", type);
  add("h3", "cabin-name", name);
  if (facts.some(Boolean)) add("p", "cabin-facts", facts.filter(Boolean).join(" · "));
  if (link) {
    const a = add("a", "cabin-link", link.text) as HTMLAnchorElement;
    a.href = link.href;
    a.target = "_blank";
    a.rel = "noopener";
  }
  return el;
}

// ---------- Cabins (OpenStreetMap) ----------
const MIN_CABIN_ZOOM = 8;
const showCabins = ref(true);
const cabinState = ref<"idle" | "zoom" | "loading" | "error">("idle");
const cabinLayer = L.layerGroup();
const cabinMarkers = new Map<string, L.Marker>();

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

const cabinCard = (c: Cabin) =>
  card(
    `${c.dnt ? "DNT · " : ""}${c.staffed ? "Turisthytte" : "Hytte"}`,
    c.name,
    [c.ele !== undefined ? `${c.ele} moh.` : "", c.beds ? `${c.beds} senger` : "", c.operator ?? ""],
    c.url ? { href: c.url, text: c.url.includes("ut.no") ? "Se hytta på ut.no →" : "Nettside →" } : undefined,
  );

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
      }).bindPopup(() => cabinCard(c), { className: "glass-popup", maxWidth: 260 });
      cabinMarkers.set(c.key, m);
      cabinLayer.addLayer(m);
    } else if (!inside && existing && !existing.isPopupOpen()) {
      cabinLayer.removeLayer(existing);
      cabinMarkers.delete(c.key);
    }
  }
  cabinState.value = "idle";
}

// ---------- regObs observations ----------
const MIN_OBS_ZOOM = 7;
const showObs = ref(false);
const obsState = ref<"idle" | "zoom" | "loading" | "error">("idle");
const obsLayer = L.layerGroup();
const obsMarkers = new Map<number, L.Marker>();
const openObs = ref<number | null>(null);
let obsRequest = 0;

const HAZARD_COLORS: Record<number, string> = { 10: "#e0f2fe", 20: "#f59e0b", 60: "#3b82f6", 70: "#22d3ee" };

const obsIcon = (o: Observation) =>
  L.divIcon({
    className: "obs-pin",
    html: `<span style="--c:${HAZARD_COLORS[o.hazard] ?? "#94a3b8"}"></span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });

async function renderObs() {
  if (!map || !showObs.value) return;
  if (map.getZoom() < MIN_OBS_ZOOM) {
    obsLayer.clearLayers();
    obsMarkers.clear();
    obsState.value = "zoom";
    return;
  }
  const req = ++obsRequest;
  if (obsMarkers.size === 0) obsState.value = "loading";
  try {
    const list = await fetchObservations(viewBox(0.2), 14);
    if (req !== obsRequest || !showObs.value) return;
    for (const o of list) {
      if (obsMarkers.has(o.id)) continue;
      const m = L.marker([o.lat, o.lon], {
        icon: obsIcon(o),
        title: `${HAZARDS[o.hazard] ?? "Observasjon"}: ${o.title}`,
        riseOnHover: true,
      }).on("click", () => (openObs.value = o.id));
      obsMarkers.set(o.id, m);
      obsLayer.addLayer(m);
    }
    obsState.value = "idle";
  } catch {
    if (req === obsRequest) obsState.value = "error";
  }
}

watch(showObs, (on) => {
  if (!map) return;
  if (on) {
    obsLayer.addTo(map);
    renderObs();
  } else {
    obsLayer.remove();
    obsState.value = "idle";
  }
});

// ---------- Wind (Open-Meteo, animated) ----------
const showWind = ref(false);
const windState = ref<"idle" | "loading" | "error">("idle");
let windLayer: (L.Layer & { setData(d: unknown): void }) | undefined;
let windRequest = 0;

async function renderWind() {
  if (!map || !showWind.value) return;
  const req = ++windRequest;
  windState.value = "loading";
  try {
    const [Lv, data] = await Promise.all([loadVelocity(), fetchWindGrid(viewBox(0.25), 12)]);
    if (req !== windRequest || !showWind.value || !map) return;
    if (!windLayer) {
      windLayer = Lv.velocityLayer({
        data,
        displayValues: false,
        maxVelocity: 20,
        velocityScale: 0.006,
        lineWidth: 1.6,
        particleMultiplier: 1 / 400,
        colorScale: ["#5eead4", "#7dd3fc", "#a5b4fc", "#f0abfc", "#fda4af"],
      }) as L.Layer & { setData(d: unknown): void };
    } else {
      windLayer.setData(data);
    }
    if (!map.hasLayer(windLayer)) windLayer.addTo(map);
    windState.value = "idle";
  } catch {
    if (req === windRequest) windState.value = "error";
  }
}

watch(showWind, (on) => {
  if (on) renderWind();
  else {
    windRequest++;
    windLayer?.remove();
    windState.value = "idle";
  }
});

// ---------- Aurora (NOAA OVATION) ----------
const showAurora = ref(false);
const auroraState = ref<"idle" | "loading" | "error">("idle");
const auroraRenderer = L.canvas({ padding: 0.3 });
const auroraLayer = L.layerGroup();
let ovation: { grid: OvationGrid; at: number } | undefined;

async function renderAurora() {
  if (!map || !showAurora.value) return;
  try {
    if (!ovation || Date.now() - ovation.at > 15 * 60_000) {
      auroraState.value = "loading";
      ovation = { grid: await fetchOvation(), at: Date.now() };
    }
    if (!showAurora.value || !map) return;
    auroraLayer.clearLayers();
    const b = viewBox(0.3);
    const box = { south: Math.max(b.south, -89), north: Math.min(b.north, 89), west: b.west, east: b.east };
    for (const [lat, lon, v] of ovation.grid.cells(box, 10)) {
      L.rectangle(
        [
          [lat - 0.5, lon - 0.5],
          [lat + 0.5, lon + 0.5],
        ],
        {
          renderer: auroraRenderer,
          stroke: false,
          fillColor: v >= 50 ? "#f0abfc" : "#4ade80",
          fillOpacity: Math.min(0.5, v / 140),
          interactive: false,
        },
      ).addTo(auroraLayer);
    }
    auroraState.value = "idle";
  } catch {
    auroraState.value = "error";
  }
}

watch(showAurora, (on) => {
  if (!map) return;
  if (on) {
    auroraLayer.addTo(map);
    renderAurora();
  } else {
    auroraLayer.remove();
    auroraState.value = "idle";
  }
});

// ---------- Offline download ----------
const TILE_CACHE = "map-tiles";
const MAX_TILES = 2500;
const offline = reactive({ busy: false, done: 0, total: 0, saved: null as number | null, message: "" });
const offlineSupported = typeof caches !== "undefined";
let offlineAbort = false;

const lon2x = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

function tilesForView(layer: string): { urls: string[]; maxZoom: number } {
  const b = viewBox();
  const z0 = Math.round(map!.getZoom());
  const urls: string[] = [];
  let maxZoom = z0;
  for (let z = z0; z <= Math.min(z0 + 3, 17); z++) {
    const [x0, x1] = [lon2x(b.west, z), lon2x(b.east, z)];
    const [y0, y1] = [lat2y(b.north, z), lat2y(b.south, z)];
    const count = (x1 - x0 + 1) * (y1 - y0 + 1);
    if (urls.length + count > MAX_TILES && z > z0) break;
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        urls.push(tiles(layer).replace("{z}", String(z)).replace("{y}", String(y)).replace("{x}", String(x)));
    maxZoom = z;
  }
  return { urls: urls.slice(0, MAX_TILES), maxZoom };
}

async function countSaved() {
  if (!offlineSupported) return;
  offline.saved = (await (await caches.open(TILE_CACHE)).keys()).length;
}

async function saveOffline() {
  const layer = BASES[base.value].tiles;
  if (!map || !layer || offline.busy) return;
  const { urls, maxZoom } = tilesForView(layer);
  const cache = await caches.open(TILE_CACHE);
  Object.assign(offline, { busy: true, done: 0, total: urls.length, message: "" });
  offlineAbort = false;
  let failed = 0;
  const queue = [...urls];
  const worker = async () => {
    while (queue.length && !offlineAbort) {
      const url = queue.shift()!;
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url, { mode: "cors" });
          if (res.ok) await cache.put(url, res);
          else failed++;
        }
      } catch {
        failed++;
      }
      offline.done++;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  offline.busy = false;
  offline.message = offlineAbort
    ? "Avbrutt."
    : `Lagret ${BASES[base.value].name.toLowerCase()} for dette området ned til zoom ${maxZoom}${failed ? ` (${failed} feilet)` : ""}.`;
  countSaved();
}

async function clearOffline() {
  offlineAbort = true;
  await caches.delete(TILE_CACHE);
  offline.message = "Lagrede kart er slettet.";
  countSaved();
}

watch(panelOpen, (open) => open && countSaved());

// ---------- Status line ----------
const status = computed(() => {
  if (showCabins.value && cabinState.value === "zoom" && showObs.value && obsState.value === "zoom")
    return "Zoom inn for å se hytter og observasjoner";
  if (showCabins.value && cabinState.value === "zoom") return "Zoom inn for å se hytter";
  if (showObs.value && obsState.value === "zoom") return "Zoom inn for å se observasjoner";
  if (cabinState.value === "loading" || obsState.value === "loading" || windState.value === "loading" || auroraState.value === "loading")
    return "Henter kartdata …";
  const failed = [
    showCabins.value && cabinState.value === "error" && "hytter",
    showObs.value && obsState.value === "error" && "observasjoner",
    showWind.value && windState.value === "error" && "vind",
    showAurora.value && auroraState.value === "error" && "nordlys",
  ].filter(Boolean);
  return failed.length ? `Kunne ikke hente ${failed.join(", ")}` : "";
});

// ---------- Map lifecycle ----------
let moveTimer: number | undefined;
let slowTimer: number | undefined;
function onMoveEnd() {
  clearTimeout(moveTimer);
  clearTimeout(slowTimer);
  moveTimer = window.setTimeout(() => {
    renderCabins();
    renderAurora();
  }, 150);
  // Network-backed layers wait until the map has settled.
  slowTimer = window.setTimeout(() => {
    renderObs();
    renderWind();
  }, 600);
}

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
  map.on("moveend", onMoveEnd);
  renderCabins();
});

onUnmounted(() => {
  clearTimeout(moveTimer);
  clearTimeout(slowTimer);
  offlineAbort = true;
  map?.remove();
});

watch(base, applyBase);
watch(active, applyOverlays);
watch(coords, (n, o) => placeMarker(!o && Boolean(n)));

// Attribution for the data-driven layers, shown only while they are on.
watch(showWind, (on) => {
  const a = '<a href="https://open-meteo.com/">Vind: Open-Meteo</a>';
  if (on) map?.attributionControl.addAttribution(a);
  else map?.attributionControl.removeAttribution(a);
});
watch(showAurora, (on) => {
  const a = '<a href="https://www.swpc.noaa.gov/">Nordlys: NOAA SWPC</a>';
  if (on) map?.attributionControl.addAttribution(a);
  else map?.attributionControl.removeAttribution(a);
});
watch(showObs, (on) => {
  const a = '<a href="https://regobs.no/">regObs</a>';
  if (on) map?.attributionControl.addAttribution(a);
  else map?.attributionControl.removeAttribution(a);
});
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
      <p v-if="status" class="glass status" role="status">{{ status }}</p>
    </Transition>

    <Transition name="panel">
      <aside v-if="panelOpen" id="layer-panel" class="glass panel">
        <h2 class="section-title">Bakgrunn</h2>
        <div class="segmented bases">
          <button v-for="(b, key) in BASES" :key="key" :aria-pressed="base === key" @click="base = key">
            {{ b.name }}
          </button>
        </div>

        <h2 class="section-title">På tur</h2>
        <label class="toggle">
          <span class="swatch" style="background: #ef4444" />
          <span>Hytter <small class="faint">(rød = DNT)</small></span>
          <input v-model="showCabins" type="checkbox" />
          <span class="switch" aria-hidden="true" />
        </label>
        <label v-for="key in overlaysIn('tur')" :key="key" class="toggle">
          <span class="swatch" :style="{ background: OVERLAYS[key].color }" />
          <span>{{ OVERLAYS[key].name }}</span>
          <input v-model="active[key]" type="checkbox" />
          <span class="switch" aria-hidden="true" />
        </label>
        <label class="toggle">
          <span class="swatch" style="background: linear-gradient(135deg, #e0f2fe 50%, #f59e0b 50%)" />
          <span>regObs <small class="faint">(siste 14 dager)</small></span>
          <input v-model="showObs" type="checkbox" />
          <span class="switch" aria-hidden="true" />
        </label>

        <h2 class="section-title">Hav</h2>
        <label v-for="key in overlaysIn('hav')" :key="key" class="toggle">
          <span class="swatch" :style="{ background: OVERLAYS[key].color }" />
          <span>
            {{ OVERLAYS[key].name }}
            <small v-if="'hint' in OVERLAYS[key]" class="faint">({{ (OVERLAYS[key] as { hint: string }).hint }})</small>
          </span>
          <input v-model="active[key]" type="checkbox" />
          <span class="switch" aria-hidden="true" />
        </label>

        <h2 class="section-title">Vær</h2>
        <label class="toggle">
          <span class="swatch" style="background: linear-gradient(90deg, #5eead4, #f0abfc)" />
          <span>Vind <small class="faint">(nå)</small></span>
          <input v-model="showWind" type="checkbox" />
          <span class="switch" aria-hidden="true" />
        </label>
        <label class="toggle">
          <span class="swatch" style="background: #4ade80" />
          <span>Nordlys <small class="faint">(sannsynlighet)</small></span>
          <input v-model="showAurora" type="checkbox" />
          <span class="switch" aria-hidden="true" />
        </label>

        <template v-if="offlineSupported">
          <h2 class="section-title">Uten nett</h2>
          <p class="offline-text muted">
            <template v-if="!BASES[base].tiles">Satellittbilder kan ikke lagres. Velg en annen bakgrunn.</template>
            <template v-else>Lagre bakgrunnskartet for området du ser, så det virker på tur uten dekning.</template>
          </p>
          <div v-if="offline.busy" class="progress" role="progressbar" :aria-valuenow="offline.done" :aria-valuemax="offline.total">
            <span :style="{ width: `${(offline.done / Math.max(offline.total, 1)) * 100}%` }" />
          </div>
          <div class="offline-actions">
            <button class="btn btn--accent" :disabled="offline.busy || !BASES[base].tiles" @click="saveOffline">
              <Download :size="16" />
              {{ offline.busy ? `${offline.done} / ${offline.total}` : "Lagre området" }}
            </button>
            <button class="btn" :disabled="!offline.saved && !offline.busy" aria-label="Slett lagrede kart" @click="clearOffline">
              <Trash2 :size="16" />
            </button>
          </div>
          <p class="offline-text faint" role="status">
            {{ offline.message || (offline.saved ? `${offline.saved} kartbiter lagret` : "") }}
          </p>
        </template>
      </aside>
    </Transition>

    <Teleport to="body">
      <ObservationSheet v-if="openObs !== null" :id="openObs" @close="openObs = null" />
    </Teleport>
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
  max-width: calc(100vw - 150px);
  margin: 0;
  padding: 8px 14px;
  border-radius: 999px;
  font-size: 13px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.panel {
  position: absolute;
  z-index: 1100;
  top: calc(72px + env(safe-area-inset-top, 0px));
  right: 12px;
  width: min(320px, calc(100vw - 24px));
  max-height: calc(100dvh - 72px - var(--nav-height) - var(--safe-bottom) - 36px - env(safe-area-inset-top, 0px));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px;
  border-radius: var(--radius);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel > * { flex-shrink: 0; }
.panel .section-title { padding: 0; margin-top: 4px; }

.bases button { flex: 1; padding-inline: 6px; }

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

.offline-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
}

.offline-text:empty { display: none; }

.offline-actions {
  display: flex;
  gap: 8px;
}

.offline-actions .btn:first-child { flex: 1; justify-content: center; }
.offline-actions .btn:disabled { opacity: 0.45; cursor: not-allowed; }

.progress {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-strong);
  overflow: hidden;
}

.progress span {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.2s;
}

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

.is-dark .overlay-salmon {
  filter: brightness(2.2) saturate(1.3) hue-rotate(30deg) drop-shadow(0 0 1.5px rgba(167, 139, 250, 0.9));
}


/* BarentsWatch draws cross-sea areas in a pale blue; tint them warning orange. */
.overlay-xsea {
  filter: sepia(1) saturate(9) hue-rotate(-25deg) brightness(1.05) drop-shadow(0 0 2px rgba(251, 146, 60, 0.8));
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

/* regObs markers: hazard colour in a ring with a surface gap */
.obs-pin span {
  position: absolute;
  inset: 2px;
  border-radius: 50%;
  background: var(--c);
  border: 2px solid rgba(7, 13, 24, 0.9);
  box-shadow: 0 0 0 2px var(--c), 0 4px 10px rgba(0, 0, 0, 0.5);
  transition: transform 0.2s var(--ease);
}

.obs-pin:hover span { transform: scale(1.2); }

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
