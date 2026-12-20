import type { Coords } from "@/composables/useLocation";
import { dayKey } from "@/utils/format";

const API = "https://api.met.no/weatherapi/locationforecast/2.0/compact";

interface Period {
  summary: { symbol_code: string };
  details?: { precipitation_amount?: number };
}
interface Entry {
  time: string;
  data: {
    instant: {
      details: {
        air_temperature: number;
        wind_speed: number;
        wind_from_direction: number;
        relative_humidity: number;
        cloud_area_fraction?: number;
      };
    };
    next_1_hours?: Period;
    next_6_hours?: Period;
    next_12_hours?: Period;
  };
}

export interface HourPoint {
  time: Date;
  temp: number;
  symbol: string;
  precip: number;
  wind: number;
  windDir: number;
  humidity: number;
  cloud: number;
}

export interface DayForecast {
  date: Date;
  min: number;
  max: number;
  symbol: string;
  precip: number;
}

export interface Forecast {
  now: HourPoint;
  hours: HourPoint[];
  days: DayForecast[];
}

const toPoint = (e: Entry): HourPoint => {
  const p = e.data.next_1_hours ?? e.data.next_6_hours ?? e.data.next_12_hours;
  const d = e.data.instant.details;
  return {
    time: new Date(e.time),
    temp: d.air_temperature,
    symbol: p?.summary.symbol_code ?? "cloudy",
    precip: p?.details?.precipitation_amount ?? 0,
    wind: d.wind_speed,
    windDir: d.wind_from_direction,
    humidity: d.relative_humidity,
    cloud: d.cloud_area_fraction ?? 0,
  };
};

export async function fetchForecast({ lat, lon }: Coords): Promise<Forecast> {
  const res = await fetch(`${API}?lat=${lat}&lon=${lon}`);
  if (!res.ok) throw new Error(`Værtjenesten svarte med feil (${res.status}).`);
  const json = await res.json();
  const series: Entry[] = json.properties.timeseries;

  const cutoff = Date.now() - 60 * 60 * 1000;
  const upcoming = series.filter((e) => new Date(e.time).getTime() >= cutoff);
  const hours = upcoming.filter((e) => e.data.next_1_hours).slice(0, 25).map(toPoint);

  const groups = new Map<string, Entry[]>();
  for (const e of series) {
    const k = dayKey(new Date(e.time));
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(e);
  }

  const days: DayForecast[] = [];
  for (const entries of groups.values()) {
    if (entries.length < 2) continue;
    const temps = entries.map((e) => e.data.instant.details.air_temperature);
    const midday =
      entries.find((e) => new Date(e.time).getHours() >= 12 && (e.data.next_6_hours || e.data.next_1_hours)) ??
      entries[Math.floor(entries.length / 2)];
    const precip = entries.reduce((sum, e) => {
      const p = e.data.next_1_hours ?? e.data.next_6_hours;
      return sum + (p?.details?.precipitation_amount ?? 0);
    }, 0);
    days.push({
      date: new Date(entries[0].time),
      min: Math.min(...temps),
      max: Math.max(...temps),
      symbol: (midday.data.next_6_hours ?? midday.data.next_1_hours ?? midday.data.next_12_hours)?.summary.symbol_code ?? "cloudy",
      precip,
    });
  }

  return { now: hours[0] ?? toPoint(upcoming[0]), hours, days: days.slice(0, 9) };
}
