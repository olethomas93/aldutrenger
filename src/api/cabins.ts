/**
 * Mountain huts from OpenStreetMap, exported to a static file by
 * `npm run update:cabins`. The ut.no API now requires login, and a live
 * Overpass query is too slow and unreliable to run on every map view.
 */
export interface Cabin {
  key: string;
  name: string;
  lat: number;
  lon: number;
  staffed: boolean;
  dnt: boolean;
  operator?: string;
  ele?: number;
  beds?: number;
  url?: string;
}

type Row = [string, number, number, number, number | null, number | null, string | null, string | null];

let cache: Promise<Cabin[]> | null = null;

export function loadCabins(): Promise<Cabin[]> {
  cache ??= fetch("/data/cabins.json")
    .then((res) => {
      if (!res.ok) throw new Error(`Fant ikke hyttedata (${res.status}).`);
      return res.json() as Promise<{ cabins: Row[] }>;
    })
    .then(({ cabins }) =>
      cabins.map(([name, lat, lon, flags, ele, beds, operator, url], i) => ({
        key: `${i}`,
        name,
        lat,
        lon,
        staffed: (flags & 1) !== 0,
        dnt: (flags & 2) !== 0,
        operator: operator ?? undefined,
        ele: ele ?? undefined,
        beds: beds ?? undefined,
        url: url ?? undefined,
      })),
    )
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}
