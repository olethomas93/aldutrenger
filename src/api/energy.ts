import type { Coords } from "@/composables/useLocation";
import { fetchCounty } from "./salmon";

/**
 * Electricity prices and the things that move them.
 *
 * - Spot prices: hvakosterstrommen.no (day-ahead prices from ENTSO-E, in NOK).
 * - Germany: Energy-Charts (Fraunhofer ISE), CC BY 4.0, via /proxy/energy-charts.
 * - Nordic production, consumption and exchange: Statnett, via /proxy/statnett.
 * - Reservoir levels: NVE.
 * - Weather: Open-Meteo, averaged over a few places in each price area.
 */

export type AreaKey = "NO1" | "NO2" | "NO3" | "NO4" | "NO5";

export const PRICE_AREAS: { key: AreaKey; name: string; nveNr: number }[] = [
  { key: "NO1", name: "Øst", nveNr: 1 },
  { key: "NO2", name: "Sør", nveNr: 2 },
  { key: "NO3", name: "Midt", nveNr: 3 },
  { key: "NO4", name: "Nord", nveNr: 4 },
  { key: "NO5", name: "Vest", nveNr: 5 },
];

/** County → price area. The borders do not follow counties exactly, so this is a best guess. */
const COUNTY_AREA: Record<string, AreaKey> = {
  "03": "NO1", "31": "NO1", "32": "NO1", "33": "NO1", "34": "NO1", "39": "NO1", "40": "NO1",
  "11": "NO2", "42": "NO2",
  "46": "NO5",
  "15": "NO3", "50": "NO3",
  "18": "NO4", "55": "NO4", "56": "NO4",
};

export async function guessPriceArea(c: Coords): Promise<AreaKey> {
  try {
    return COUNTY_AREA[(await fetchCounty(c)).id] ?? "NO1";
  } catch {
    return "NO1";
  }
}

// ---------- Spot prices ----------

export interface PricePoint {
  start: Date;
  end: Date;
  /** NOK per kWh, without VAT */
  nok: number;
}

const osloDate = (d: Date) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { y: p.year, m: p.month, d: p.day };
};

/** Prices for one day, or null when they are not published yet (tomorrow's come around 13:00). */
async function fetchDayPrices(area: AreaKey, day: Date): Promise<{ points: PricePoint[]; eurNok: number } | null> {
  const { y, m, d } = osloDate(day);
  const res = await fetch(`https://www.hvakosterstrommen.no/api/v1/prices/${y}/${m}-${d}_${area}.json`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Strømprisene svarte med feil (${res.status}).`);
  const rows: { NOK_per_kWh: number; EXR: number; time_start: string; time_end: string }[] = await res.json();
  if (!rows.length) return null;
  return {
    points: rows.map((r) => ({ start: new Date(r.time_start), end: new Date(r.time_end), nok: r.NOK_per_kWh })),
    eurNok: rows[0].EXR,
  };
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1);

// ---------- Germany ----------

async function fetchGermanyToday(eurNok: number): Promise<{ avgNok: number } | null> {
  const res = await fetch("/proxy/energy-charts/price?bzn=DE-LU");
  if (!res.ok) return null;
  const j: { unix_seconds: number[]; price: (number | null)[] } = await res.json();
  const today = osloDate(new Date());
  const prices = j.price.filter((p, i): p is number => {
    const d = osloDate(new Date(j.unix_seconds[i] * 1000));
    return p !== null && d.d === today.d && d.m === today.m;
  });
  if (!prices.length) return null;
  // EUR/MWh → NOK/kWh
  return { avgNok: (avg(prices) * eurNok) / 1000 };
}

// ---------- Nordic power balance (Statnett) ----------

export interface CountryBalance {
  code: string;
  name: string;
  production: number; // MW
  consumption: number;
  /** Positive = import, negative = export */
  netExchange: number;
  mix: { hydro: number; wind: number; thermal: number; nuclear: number; other: number };
}

export interface NordicBalance {
  measuredAt: Date;
  countries: CountryBalance[];
}

const COUNTRY_NAMES: Record<string, string> = {
  NO: "Norge", SE: "Sverige", DK: "Danmark", FI: "Finland", EE: "Estland", LV: "Latvia", LT: "Litauen",
};

interface StatnettCell { value: string; titleTranslationId: string | null }

async function fetchNordicBalance(): Promise<NordicBalance | null> {
  const res = await fetch("/proxy/statnett/ProductionConsumption/GetLatestDetailedOverview");
  if (!res.ok) return null;
  const j: Record<string, StatnettCell[]> & { MeasuredAt: number } = await res.json();
  // Values look like "20 281" (with a narrow space) or "-" for none.
  const num = (s: string | undefined) => {
    const n = Number((s ?? "").replace(/[^\d-]/g, "").replace(/^-$/, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const read = (key: string, code: string) =>
    num(j[key]?.find((c) => c.titleTranslationId?.endsWith(`${key.replace("Data", "")}${code}Desc`))?.value);

  const countries = Object.keys(COUNTRY_NAMES).map((code) => {
    const hydro = read("HydroData", code);
    const wind = read("WindData", code);
    const thermal = read("ThermalData", code);
    const nuclear = read("NuclearData", code);
    const other = read("NotSpecifiedData", code);
    return {
      code,
      name: COUNTRY_NAMES[code],
      production: read("ProductionData", code),
      consumption: read("ConsumptionData", code),
      netExchange: read("NetExchangeData", code),
      mix: { hydro, wind, thermal, nuclear, other },
    };
  });
  return { measuredAt: new Date(j.MeasuredAt), countries };
}

// ---------- Reservoirs (NVE) ----------

export interface ReservoirNow {
  week: number;
  fill: number;
  change: number;
}

async function fetchReservoirArea(nveNr: number): Promise<ReservoirNow | null> {
  const res = await fetch("https://biapi.nve.no/magasinstatistikk/api/Magasinstatistikk/HentOffentligDataSisteUke");
  if (!res.ok) return null;
  const rows: { omrType: string; omrnr: number; iso_uke: number; fyllingsgrad: number; endring_fyllingsgrad: number }[] =
    await res.json();
  const r = rows.find((x) => x.omrType === "EL" && x.omrnr === nveNr);
  return r ? { week: r.iso_uke, fill: r.fyllingsgrad, change: r.endring_fyllingsgrad } : null;
}

// ---------- Weather in the price area ----------

/** A few places spread over each area: cities (demand) and mountains (inflow, wind). */
const AREA_POINTS: Record<AreaKey, { lat: number; lon: number }[]> = {
  NO1: [{ lat: 59.91, lon: 10.75 }, { lat: 60.79, lon: 11.07 }, { lat: 60.99, lon: 9.23 }],
  NO2: [{ lat: 58.15, lon: 8.0 }, { lat: 58.97, lon: 5.73 }, { lat: 58.88, lon: 6.85 }],
  NO3: [{ lat: 63.43, lon: 10.4 }, { lat: 62.74, lon: 7.16 }, { lat: 62.57, lon: 11.38 }],
  NO4: [{ lat: 67.28, lon: 14.4 }, { lat: 69.65, lon: 18.96 }, { lat: 66.31, lon: 14.14 }],
  NO5: [{ lat: 60.39, lon: 5.32 }, { lat: 61.45, lon: 5.85 }, { lat: 60.63, lon: 6.42 }],
};

export interface AreaWeatherDay {
  date: Date;
  temp: number;
  precip: number;
  wind: number;
}

async function fetchAreaWeather(area: AreaKey): Promise<AreaWeatherDay[] | null> {
  const pts = AREA_POINTS[area];
  const q = new URLSearchParams({
    latitude: pts.map((p) => p.lat).join(","),
    longitude: pts.map((p) => p.lon).join(","),
    daily: "temperature_2m_mean,precipitation_sum,wind_speed_10m_mean",
    wind_speed_unit: "ms",
    timezone: "Europe/Oslo",
    forecast_days: "7",
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!res.ok) return null;
  const rows: { daily: { time: string[]; temperature_2m_mean: number[]; precipitation_sum: number[]; wind_speed_10m_mean: number[] } }[] =
    await res.json();
  return rows[0].daily.time.map((t, i) => ({
    date: new Date(`${t}T12:00:00`),
    temp: avg(rows.map((r) => r.daily.temperature_2m_mean[i])),
    precip: avg(rows.map((r) => r.daily.precipitation_sum[i])),
    wind: avg(rows.map((r) => r.daily.wind_speed_10m_mean[i])),
  }));
}

// ---------- Everything for the energy page ----------

export interface EnergyOverview {
  area: AreaKey;
  today: PricePoint[];
  tomorrow: PricePoint[] | null;
  /** Today's average price in every area, NOK/kWh without VAT */
  areaAverages: { key: AreaKey; avg: number }[];
  germany: { avgNok: number } | null;
  balance: NordicBalance | null;
  reservoir: ReservoirNow | null;
  weather: AreaWeatherDay[] | null;
}

const optional = <T>(p: Promise<T | null>) => p.catch(() => null);

export async function fetchEnergy(area: AreaKey): Promise<EnergyOverview> {
  const now = new Date();
  const tomorrowDate = new Date(now.getTime() + 86400_000);
  const nveNr = PRICE_AREAS.find((a) => a.key === area)!.nveNr;

  const [todayAll, tomorrow, balance, reservoir, weather] = await Promise.all([
    Promise.all(PRICE_AREAS.map((a) => optional(fetchDayPrices(a.key, now)))),
    optional(fetchDayPrices(area, tomorrowDate)),
    optional(fetchNordicBalance()),
    optional(fetchReservoirArea(nveNr)),
    optional(fetchAreaWeather(area)),
  ]);

  const own = todayAll[PRICE_AREAS.findIndex((a) => a.key === area)];
  if (!own) throw new Error("Fant ikke strømpriser for i dag. Prøv igjen litt senere.");
  const germany = await optional(fetchGermanyToday(own.eurNok));

  return {
    area,
    today: own.points,
    tomorrow: tomorrow?.points ?? null,
    areaAverages: PRICE_AREAS.flatMap((a, i) => {
      const d = todayAll[i];
      return d ? [{ key: a.key, avg: avg(d.points.map((p) => p.nok)) }] : [];
    }),
    germany,
    balance,
    reservoir,
    weather,
  };
}

/** Light summary for the home screen. */
export async function fetchPriceNow(c: Coords): Promise<{ area: AreaKey; now: number; avg: number }> {
  const area = storedArea() ?? (await guessPriceArea(c));
  const day = await fetchDayPrices(area, new Date());
  if (!day) throw new Error("Ingen priser ennå.");
  const t = Date.now();
  const cur = day.points.find((p) => p.start.getTime() <= t && t < p.end.getTime()) ?? day.points[0];
  return { area, now: cur.nok, avg: avg(day.points.map((p) => p.nok)) };
}

// ---------- Settings ----------

const AREA_KEY = "friliv:price-area";
const VAT_KEY = "friliv:price-vat";

export function storedArea(): AreaKey | null {
  const v = localStorage.getItem(AREA_KEY);
  return PRICE_AREAS.some((a) => a.key === v) ? (v as AreaKey) : null;
}
export const storeArea = (a: AreaKey) => localStorage.setItem(AREA_KEY, a);
export const storedVat = () => localStorage.getItem(VAT_KEY) !== "0";
export const storeVat = (on: boolean) => localStorage.setItem(VAT_KEY, on ? "1" : "0");

/** Price in øre/kWh, with 25 % VAT unless the area is VAT exempt (Nord-Norge). */
export const toOre = (nok: number, area: AreaKey, vat: boolean) => nok * 100 * (vat && area !== "NO4" ? 1.25 : 1);
