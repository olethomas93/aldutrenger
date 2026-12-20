import type { Coords } from "@/composables/useLocation";
import { distanceKm } from "./barentswatch";

/**
 * Webcams near the user, nearest first.
 *
 * Source: the Windy Webcams API (free key from https://api.windy.com/keys,
 * set as VITE_WINDY_WEBCAMS_KEY). Its image links expire after about ten
 * minutes, so the list is refreshed more often than that. Without a key only
 * the Strandafjellet cameras are shown.
 */
const WINDY = "https://api.windy.com/webcams/api/v3/webcams";
const KEY = import.meta.env.VITE_WINDY_WEBCAMS_KEY as string | undefined;

export interface Webcam {
  id: string;
  name: string;
  place: string;
  distanceKm: number;
  /** Still image; `t` busts the cache for cameras that update in place. */
  image: (t: number) => string;
  link: string;
  source: "windy" | "strandafjellet";
  updated?: Date;
}

export interface WebcamList {
  cams: Webcam[];
  /** False when no Windy key is configured, so only local cameras are listed. */
  nearbyEnabled: boolean;
}

const STRANDA = { lat: 62.297, lon: 6.977 };
const strandaCam = (port: number, n: number, c: Coords): Webcam => {
  const base = `https://camera.strandafjellet.no:${port}/axis-cgi`;
  return {
    id: `stranda-${port}`,
    name: `Strandafjellet ${n}`,
    place: "Stranda",
    distanceKm: distanceKm(c, STRANDA),
    image: (t) => `${base}/jpg/image.cgi?resolution=800x450&t=${t}`,
    link: `${base}/mjpg/video.cgi?resolution=800x450`,
    source: "strandafjellet",
  };
};

interface WindyCam {
  webcamId: number;
  title: string;
  status: string;
  lastUpdatedOn?: string;
  images?: { current?: { preview?: string } };
  location?: { latitude: number; longitude: number; city?: string; region?: string };
}

async function fetchWindy(c: Coords, radiusKm: number): Promise<Webcam[]> {
  const q = new URLSearchParams({
    nearby: `${c.lat.toFixed(3)},${c.lon.toFixed(3)},${radiusKm}`,
    limit: "24",
    include: "images,location",
    lang: "no",
  });
  const res = await fetch(`${WINDY}?${q}`, { headers: { "x-windy-api-key": KEY! } });
  if (!res.ok) throw new Error(`Webkameratjenesten svarte med feil (${res.status}).`);
  const json: { webcams: WindyCam[] } = await res.json();
  return json.webcams
    .filter((w) => w.status === "active" && w.images?.current?.preview && w.location)
    .map((w) => {
      const preview = w.images!.current!.preview!;
      const loc = w.location!;
      return {
        id: `windy-${w.webcamId}`,
        name: w.title,
        place: [loc.city, loc.region].filter(Boolean).join(", "),
        distanceKm: distanceKm(c, { lat: loc.latitude, lon: loc.longitude }),
        // Windy's links are signed; adding parameters would break them.
        image: () => preview,
        link: `https://www.windy.com/webcams/${w.webcamId}`,
        source: "windy" as const,
        updated: w.lastUpdatedOn ? new Date(w.lastUpdatedOn) : undefined,
      };
    });
}

export async function fetchWebcams(c: Coords): Promise<WebcamList> {
  const local = [8447, 8442, 8444].map((p, i) => strandaCam(p, i + 1, c));
  if (!KEY) return { cams: local, nearbyEnabled: false };

  // Widen the search until there is a handful of cameras.
  let nearby: Webcam[] = [];
  for (const r of [50, 150, 250]) {
    nearby = await fetchWindy(c, r);
    if (nearby.length >= 6) break;
  }
  const cams = [...nearby, ...local.filter((s) => s.distanceKm <= 250)].sort((a, b) => a.distanceKm - b.distanceKm);
  return { cams, nearbyEnabled: true };
}
