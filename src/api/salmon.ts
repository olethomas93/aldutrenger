import type { Coords } from "@/composables/useLocation";

const API = "https://laksebors.inatur.no/graphql";
const COUNTY_LOOKUP = "https://ws.geonorge.no/kommuneinfo/v1/punkt";

export interface River {
  id: number;
  name: string;
  url?: string;
}

export interface Catch {
  river: string;
  species: string;
  kg: number;
  date: Date;
  week: number;
  zone: string;
  gear: string;
  farmed: boolean;
  photo?: string;
}

async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Laksebørsen svarte med feil (${res.status}).`);
  const json = await res.json();
  if (!json.data) throw new Error("Laksebørsen svarte ikke som forventet.");
  return json.data as T;
}

// The angler's name is also in the API; we deliberately never request it.
const CATCH_FIELDS = "ElvNavn ART KG DATO UKE SONE Redskap Oppdrett Bildefil";

interface RawCatch {
  ElvNavn: string;
  ART: string;
  KG: number;
  DATO: string;
  UKE?: string;
  SONE: string;
  Redskap: string;
  Oppdrett: string;
  Bildefil?: string | null;
}

const toCatch = (c: RawCatch): Catch => {
  const date = new Date(Number(c.DATO));
  return {
    river: c.ElvNavn,
    species: c.ART,
    kg: c.KG,
    date,
    week: Number(c.UKE) || isoWeek(date),
    zone: (c.SONE ?? "").trim(),
    gear: c.Redskap,
    farmed: c.Oppdrett === "J",
    photo: c.Bildefil ? `https:${c.Bildefil}` : undefined,
  };
};

export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export async function fetchCounty({ lat, lon }: Coords): Promise<{ id: string; name: string }> {
  const res = await fetch(`${COUNTY_LOOKUP}?nord=${lat}&ost=${lon}&koordsys=4258`);
  if (!res.ok) throw new Error("Fant ikke fylket for posisjonen.");
  const j = await res.json();
  return { id: j.fylkesnummer, name: j.fylkesnavn };
}

/** The API returns empty names for pages larger than 50, so page through it. */
export async function fetchRivers(countyId: string): Promise<River[]> {
  if (!/^\d{2}$/.test(countyId)) return [];
  const out: River[] = [];
  for (let offset = 0; offset < 500; offset += 50) {
    const data = await gql<{ rivers: { ID: string; NAVN: string | null; Url: string | null }[] | null }>(
      `{ rivers(countyId: "${countyId}", offset: ${offset}, limit: 50) { ID NAVN Url } }`,
    );
    const page = data.rivers ?? [];
    for (const r of page) {
      if (r.NAVN) out.push({ id: Number(r.ID), name: r.NAVN.trim(), url: r.Url || undefined });
    }
    if (page.length < 50) break;
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "nb"));
}

export async function fetchRiver(id: number): Promise<River> {
  if (!Number.isInteger(id)) throw new Error("Ugyldig elv.");
  const data = await gql<{ riverInfo: { ID: string; NAVN: string; Url: string } | null }>(
    `{ riverInfo(riverId: ${id}) { ID NAVN Url } }`,
  );
  if (!data.riverInfo) throw new Error("Fant ikke elva.");
  return { id, name: data.riverInfo.NAVN.trim(), url: data.riverInfo.Url || undefined };
}

export async function fetchCatches(riverId: number, year: number): Promise<Catch[]> {
  const data = await gql<{ catches: RawCatch[] | null }>(
    `query($id: Int!, $y: String!) { catches(riverId: $id, year: $y, offset: 0, limit: 2000) { ${CATCH_FIELDS} } }`,
    { id: riverId, y: String(year) },
  );
  return (data.catches ?? []).map(toCatch).sort((a, b) => b.date.getTime() - a.date.getTime());
}

export async function fetchLatestCatches(): Promise<Catch[]> {
  const data = await gql<{ latestCatches: RawCatch[] | null }>(`{ latestCatches { ${CATCH_FIELDS} } }`);
  return (data.latestCatches ?? []).map(toCatch);
}

export interface SalmonOverview {
  county: { id: string; name: string };
  rivers: River[];
  latest: Catch[];
}

export async function fetchSalmonOverview(c: Coords): Promise<SalmonOverview> {
  const county = await fetchCounty(c);
  const [rivers, latest] = await Promise.all([
    fetchRivers(county.id).catch(() => []),
    fetchLatestCatches().catch(() => []),
  ]);
  return { county, rivers, latest };
}
