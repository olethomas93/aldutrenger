import type { Coords } from "@/composables/useLocation";

/** BarentsWatch's open GeoServer (no login needed). */
const WFS = "https://geo.barentswatch.no/geoserver/bw/ows";

function wfsUrl(typeName: string, box: [number, number, number, number], extra: Record<string, string> = {}) {
  const [south, west, north, east] = box;
  return `${WFS}?${new URLSearchParams({
    service: "WFS",
    version: "2.0.0",
    request: "GetFeature",
    typeNames: `bw:${typeName}`,
    outputFormat: "application/json",
    bbox: `${south},${west},${north},${east},urn:ogc:def:crs:EPSG::4326`,
    ...extra,
  })}`;
}

const boxAround = ({ lat, lon }: Coords, km: number): [number, number, number, number] => {
  const dLat = km / 111;
  const dLon = km / (111 * Math.cos((lat * Math.PI) / 180));
  return [lat - dLat, lon - dLon, lat + dLat, lon + dLon];
};

/** Distance in km (equirectangular; fine at these distances). */
export function distanceKm(a: Coords, b: Coords): number {
  const x = ((b.lon - a.lon) * Math.PI) / 180 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const y = ((b.lat - a.lat) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * 6371;
}

// ---------- Wave forecast ----------

export interface WaveStep {
  time: Date;
  hs: number; // significant wave height, m
  hmax: number;
  period: number; // s
  dir: number; // degrees, where waves come from
  hsOffshore: number;
}

export interface WaveForecast {
  distanceKm: number;
  point: Coords;
  steps: WaveStep[];
  now: WaveStep;
  /** Periods with forecast cross sea (krysssjø) within ~20 km, merged across 3-hour steps. */
  crossSea: CrossSeaPeriod[];
}

export interface CrossSeaPeriod {
  from: Date;
  to: Date;
  maxHs: number;
}

interface WaveFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    modelname: string;
    idnumber: number;
    forcastdatetime: string;
    hslocal: number;
    hmaxlocal: number;
    tplocal: number;
    dirlocal: number;
    hsoffshore: number;
  };
}

/**
 * Cross sea is forecast only for a few exposed areas (Stad, Hustadvika,
 * Vestfjorden, outer Oslofjord), so an empty list is the normal case.
 */
async function fetchCrossSea(c: Coords): Promise<CrossSeaPeriod[]> {
  const res = await fetch(
    wfsUrl("waveforecast_xseas_area_latest", boxAround(c, 20), { propertyName: "forcastdatetime,hslocal" }),
  );
  if (!res.ok) return [];
  const { features }: { features: { properties: { forcastdatetime: string; hslocal: number } }[] } = await res.json();
  const byTime = new Map<number, number>();
  for (const f of features) {
    const t = new Date(f.properties.forcastdatetime).getTime();
    byTime.set(t, Math.max(byTime.get(t) ?? 0, f.properties.hslocal));
  }
  const STEP = 3 * 3600_000;
  const periods: CrossSeaPeriod[] = [];
  for (const [t, hs] of [...byTime].sort((a, b) => a[0] - b[0])) {
    if (t + STEP < Date.now()) continue;
    const last = periods.at(-1);
    if (last && t - last.to.getTime() <= 0) {
      last.to = new Date(t + STEP);
      last.maxHs = Math.max(last.maxHs, hs);
    } else {
      periods.push({ from: new Date(t), to: new Date(t + STEP), maxHs: hs });
    }
  }
  return periods;
}

export async function fetchWaves(c: Coords): Promise<WaveForecast> {
  const crossSea = fetchCrossSea(c).catch(() => []);
  const res = await fetch(wfsUrl("waveforecast_area_point_latest", boxAround(c, 30)));
  if (!res.ok) throw new Error(`BarentsWatch svarte med feil (${res.status}).`);
  const { features }: { features: WaveFeature[] } = await res.json();
  if (!features.length) {
    throw new Error("BarentsWatch har ikke bølgevarsel nær posisjonen din. Varselet dekker utvalgte kystområder.");
  }

  // Pick the closest forecast point, then all its time steps.
  const pos = (f: WaveFeature) => ({ lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] });
  const nearest = features.reduce((best, f) => (distanceKm(c, pos(f)) < distanceKm(c, pos(best)) ? f : best));
  const key = `${nearest.properties.modelname}|${nearest.properties.idnumber}`;
  const steps = features
    .filter((f) => `${f.properties.modelname}|${f.properties.idnumber}` === key)
    .map((f) => ({
      time: new Date(f.properties.forcastdatetime),
      hs: f.properties.hslocal,
      hmax: f.properties.hmaxlocal,
      period: f.properties.tplocal,
      dir: f.properties.dirlocal,
      hsOffshore: f.properties.hsoffshore,
    }))
    .sort((a, b) => a.time.getTime() - b.time.getTime());

  const now = Date.now();
  const current = steps.reduce((best, s) =>
    Math.abs(s.time.getTime() - now) < Math.abs(best.time.getTime() - now) ? s : best,
  );
  return { distanceKm: distanceKm(c, pos(nearest)), point: pos(nearest), steps, now: current, crossSea: await crossSea };
}
