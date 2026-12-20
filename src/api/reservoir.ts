const BASE = "https://biapi.nve.no/magasinstatistikk/api/Magasinstatistikk";

export interface Area {
  key: string;
  type: "NO" | "EL";
  nr: number;
  name: string;
  description: string;
}

export interface WeekPoint {
  week: number;
  fill: number; // 0–1
}

export interface Normal {
  week: number;
  min: number;
  median: number;
  max: number;
}

export interface AreaSeries {
  area: Area;
  latest: {
    date: Date;
    week: number;
    fill: number;
    change: number;
    capacityTWh: number;
    fillTWh: number;
    nextPublish: Date;
  };
  thisYear: { year: number; points: WeekPoint[] };
  lastYear: { year: number; points: WeekPoint[] };
  normal: Normal[];
}

interface RawWeek {
  dato_Id: string;
  omrType: string;
  omrnr: number;
  iso_aar: number;
  iso_uke: number;
  fyllingsgrad: number;
  kapasitet_TWh: number;
  fylling_TWh: number;
  neste_Publiseringsdato: string;
  endring_fyllingsgrad: number;
}

interface RawNormal {
  omrType: string;
  omrnr: number;
  iso_uke: number;
  minFyllingsgrad: number;
  medianFyllingsGrad: number;
  maxFyllingsgrad: number;
}

export const AREAS: Area[] = [
  { key: "NO0", type: "NO", nr: 0, name: "Norge", description: "Hele landet" },
  { key: "EL1", type: "EL", nr: 1, name: "NO1 Øst", description: "Sørøst-Norge" },
  { key: "EL2", type: "EL", nr: 2, name: "NO2 Sørvest", description: "Sørvest-Norge" },
  { key: "EL3", type: "EL", nr: 3, name: "NO3 Midt", description: "Midt-Norge" },
  { key: "EL4", type: "EL", nr: 4, name: "NO4 Nord", description: "Nord-Norge" },
  { key: "EL5", type: "EL", nr: 5, name: "NO5 Vest", description: "Vest-Norge" },
];

export interface ReservoirData {
  series(areaKey: string): AreaSeries | null;
}

/** Downloads the full public history (~0.9 MB compressed) once, then slices it per area. */
export async function fetchReservoirs(): Promise<ReservoirData> {
  const [hist, normals] = await Promise.all([
    fetch(`${BASE}/HentOffentligData`).then((r) => {
      if (!r.ok) throw new Error(`NVE svarte med feil (${r.status}).`);
      return r.json() as Promise<RawWeek[]>;
    }),
    fetch(`${BASE}/HentOffentligDataMinMaxMedian`).then((r) => (r.ok ? (r.json() as Promise<RawNormal[]>) : [])),
  ]);

  return {
    series(areaKey) {
      const area = AREAS.find((a) => a.key === areaKey);
      if (!area) return null;
      const rows = hist
        .filter((r) => r.omrType === area.type && r.omrnr === area.nr)
        .sort((a, b) => a.dato_Id.localeCompare(b.dato_Id));
      const last = rows.at(-1);
      if (!last) return null;
      const year = last.iso_aar;
      const pts = (y: number) =>
        rows.filter((r) => r.iso_aar === y).map((r) => ({ week: r.iso_uke, fill: r.fyllingsgrad }));
      return {
        area,
        latest: {
          date: new Date(last.dato_Id),
          week: last.iso_uke,
          fill: last.fyllingsgrad,
          change: last.endring_fyllingsgrad,
          capacityTWh: last.kapasitet_TWh,
          fillTWh: last.fylling_TWh,
          nextPublish: new Date(last.neste_Publiseringsdato),
        },
        thisYear: { year, points: pts(year) },
        lastYear: { year: year - 1, points: pts(year - 1) },
        normal: normals
          .filter((n) => n.omrType === area.type && n.omrnr === area.nr)
          .map((n) => ({ week: n.iso_uke, min: n.minFyllingsgrad, median: n.medianFyllingsGrad, max: n.maxFyllingsgrad }))
          .sort((a, b) => a.week - b.week),
      };
    },
  };
}

/** Small request for the home tile: this week's fill for the whole country. */
export async function fetchLatestFill(): Promise<{ week: number; fill: number; change: number }> {
  const res = await fetch(`${BASE}/HentOffentligDataSisteUke`);
  if (!res.ok) throw new Error(`NVE svarte med feil (${res.status}).`);
  const rows: RawWeek[] = await res.json();
  const no = rows.find((r) => r.omrType === "NO") ?? rows[0];
  return { week: no.iso_uke, fill: no.fyllingsgrad, change: no.endring_fyllingsgrad };
}
