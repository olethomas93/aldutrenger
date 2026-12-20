import type { Coords } from "@/composables/useLocation";

const API = "https://vannstand.kartverket.no/tideapi.php";

export interface TidePoint {
  time: Date;
  value: number;
}
export interface TideExtreme extends TidePoint {
  kind: "high" | "low";
}
export interface TideData {
  station: string;
  current: TidePoint | null;
  curve: TidePoint[];
  extremes: TideExtreme[];
  nextHigh?: TideExtreme;
  nextLow?: TideExtreme;
}

const iso = (d: Date) => d.toISOString().slice(0, 16);

async function request(coords: Coords, params: Record<string, string>): Promise<Document> {
  const q = new URLSearchParams({
    tide_request: "locationdata",
    lat: String(coords.lat),
    lon: String(coords.lon),
    refcode: "cd",
    lang: "nb",
    dst: "0",
    tzone: "0",
    ...params,
  });
  const res = await fetch(`${API}?${q}`);
  if (!res.ok) throw new Error(`Tidevannstjenesten svarte med feil (${res.status}).`);
  const doc = new DOMParser().parseFromString(await res.text(), "text/xml");
  const nodata = doc.querySelector("nodata");
  if (nodata) {
    throw new Error(
      "Det finnes ikke vannstandsdata for posisjonen din. Den ligger for langt fra kysten.",
    );
  }
  return doc;
}

const points = (doc: Document, type: string): TidePoint[] =>
  Array.from(doc.querySelectorAll(`data[type="${type}"] waterlevel`)).map((w) => ({
    time: new Date(w.getAttribute("time")!),
    value: Number(w.getAttribute("value")),
  }));

export async function fetchTide(coords: Coords): Promise<TideData> {
  const now = Date.now();
  const h = 3600_000;

  const [tab, all] = await Promise.all([
    request(coords, {
      datatype: "TAB",
      interval: "10",
      fromtime: iso(new Date(now - 12 * h)),
      totime: iso(new Date(now + 48 * h)),
    }),
    request(coords, {
      datatype: "ALL",
      interval: "10",
      fromtime: iso(new Date(now - 6 * h)),
      totime: iso(new Date(now + 18 * h)),
    }),
  ]);

  const station = all.querySelector("location")?.getAttribute("name") ?? "";
  const extremes: TideExtreme[] = Array.from(tab.querySelectorAll("waterlevel")).map((w) => ({
    time: new Date(w.getAttribute("time")!),
    value: Number(w.getAttribute("value")),
    kind: w.getAttribute("flag") === "high" ? "high" : "low",
  }));

  const observations = points(all, "observation").filter((p) => p.time.getTime() <= now);
  const prediction = points(all, "prediction");
  const forecast = points(all, "forecast");
  const curve = forecast.length > prediction.length / 2 ? forecast : prediction;

  const nearest = curve.reduce<TidePoint | null>(
    (best, p) =>
      !best || Math.abs(p.time.getTime() - now) < Math.abs(best.time.getTime() - now) ? p : best,
    null,
  );

  const future = extremes.filter((e) => e.time.getTime() > now);
  return {
    station,
    current: observations.at(-1) ?? nearest,
    curve,
    extremes,
    nextHigh: future.find((e) => e.kind === "high"),
    nextLow: future.find((e) => e.kind === "low"),
  };
}
