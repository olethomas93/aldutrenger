import type { Coords } from "@/composables/useLocation";

const KP_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json";
const OVATION_URL = "https://services.swpc.noaa.gov/json/ovation_aurora_latest.json";

export interface KpPoint {
  time: Date;
  kp: number;
  kind: "observed" | "estimated" | "predicted";
}

export interface OvationGrid {
  forecastTime: Date;
  /** probability (0–100) indexed by [lon 0..359][lat -90..90] */
  at(lat: number, lon: number): number;
  /** Cells with a probability of at least `min` inside a lat/lon box. */
  cells(box: { south: number; north: number; west: number; east: number }, min: number): [number, number, number][];
}

export async function fetchKp(): Promise<KpPoint[]> {
  const res = await fetch(KP_URL);
  if (!res.ok) throw new Error(`Nordlysvarselet svarte med feil (${res.status}).`);
  const rows: { time_tag: string; kp: number; observed: KpPoint["kind"] }[] = await res.json();
  return rows.map((r) => ({ time: new Date(`${r.time_tag}Z`), kp: Number(r.kp), kind: r.observed }));
}

export async function fetchOvation(): Promise<OvationGrid> {
  const res = await fetch(OVATION_URL);
  if (!res.ok) throw new Error(`Nordlysmodellen svarte med feil (${res.status}).`);
  const json: { "Forecast Time": string; coordinates: [number, number, number][] } = await res.json();
  const grid = new Uint8Array(360 * 181);
  for (const [lon, lat, v] of json.coordinates) grid[lon * 181 + (lat + 90)] = v;
  const norm = (lon: number) => ((Math.round(lon) % 360) + 360) % 360;
  return {
    forecastTime: new Date(json["Forecast Time"]),
    at: (lat, lon) => grid[norm(lon) * 181 + Math.round(lat) + 90],
    cells: (box, min) => {
      const out: [number, number, number][] = [];
      for (let lat = Math.floor(box.south); lat <= Math.ceil(box.north); lat++) {
        for (let lon = Math.floor(box.west); lon <= Math.ceil(box.east); lon++) {
          const v = grid[norm(lon) * 181 + lat + 90];
          if (v >= min) out.push([lat, lon, v]);
        }
      }
      return out;
    },
  };
}

export interface AuroraOutlook {
  probability: number;
  kpNow: number;
  kpMaxTonight: number;
  kp: KpPoint[];
  forecastTime: Date;
}

export async function fetchAurora({ lat, lon }: Coords): Promise<AuroraOutlook> {
  const [kp, ovation] = await Promise.all([fetchKp(), fetchOvation()]);
  const now = Date.now();
  const current = [...kp].reverse().find((k) => k.time.getTime() <= now) ?? kp[0];
  const tonight = kp.filter((k) => k.time.getTime() >= now - 3 * 3600_000 && k.time.getTime() <= now + 18 * 3600_000);
  return {
    probability: ovation.at(lat, lon),
    kpNow: current.kp,
    kpMaxTonight: Math.max(...tonight.map((k) => k.kp), current.kp),
    kp: kp.filter((k) => k.time.getTime() >= now - 12 * 3600_000),
    forecastTime: ovation.forecastTime,
  };
}
