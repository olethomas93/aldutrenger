import type { Coords } from "@/composables/useLocation";

const API = "https://api.regobs.no/v5";

export const HAZARDS: Record<number, string> = { 10: "Snø", 20: "Jord", 60: "Vann", 70: "Is" };

export interface Observation {
  id: number;
  hazard: number;
  time: Date;
  title: string;
  observer: string;
  lat: number;
  lon: number;
  forms: string[];
  thumbnail?: string;
  images: number;
}

export interface ObservationDetail {
  id: number;
  hazardName: string;
  time: Date;
  observer: string;
  place: string;
  height?: number;
  images: { url: string; caption: string }[];
  sections: { name: string; facts: { label: string; value: string }[] }[];
}

export interface Box {
  south: number;
  west: number;
  north: number;
  east: number;
}

interface RawGlance {
  RegId: number;
  GeoHazardTID: number;
  DtObsTime: string;
  NickName: string;
  Title: string;
  Latitude: number;
  Longitude: number;
  FormNames: string[];
  FirstAttachmentUrl?: string;
  AttachmentsCount: number;
}

export async function fetchObservations(box: Box, days = 7): Promise<Observation[]> {
  const from = new Date(Date.now() - days * 86400_000).toISOString();
  const res = await fetch(`${API}/Search/AtAGlance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      Extent: {
        TopLeft: { Latitude: box.north, Longitude: box.west },
        BottomRight: { Latitude: box.south, Longitude: box.east },
      },
      LangKey: 1,
      SelectedGeoHazards: Object.keys(HAZARDS).map(Number),
      FromDtObsTime: from,
      NumberOfRecords: 200,
    }),
  });
  if (!res.ok) throw new Error(`regObs svarte med feil (${res.status}).`);
  const rows: RawGlance[] = await res.json();
  return rows
    .map((r) => ({
      id: r.RegId,
      hazard: r.GeoHazardTID,
      time: new Date(r.DtObsTime),
      title: r.Title,
      observer: r.NickName,
      lat: r.Latitude,
      lon: r.Longitude,
      forms: r.FormNames ?? [],
      thumbnail: r.FirstAttachmentUrl || undefined,
      images: r.AttachmentsCount ?? 0,
    }))
    .sort((a, b) => b.time.getTime() - a.time.getTime());
}

/** Observations within ~`km` of a point. */
export function fetchObservationsNear({ lat, lon }: Coords, km = 40, days = 7) {
  const dLat = km / 111;
  const dLon = km / (111 * Math.cos((lat * Math.PI) / 180));
  return fetchObservations({ south: lat - dLat, north: lat + dLat, west: lon - dLon, east: lon + dLon }, days);
}

interface RawDetail {
  RegId: number;
  GeoHazardName: string;
  DtObsTime: string;
  Observer?: { NickName?: string };
  ObsLocation?: { Title?: string; Height?: number };
  Attachments?: { UrlFormats?: { Large?: string; Medium?: string }; RegistrationName?: string; Comment?: string }[];
  Summaries?: { RegistrationName: string; Summaries?: { Header: string; Value: string }[] }[];
}

export async function fetchObservation(id: number): Promise<ObservationDetail> {
  const res = await fetch(`${API}/Registration/${id}/1`);
  if (!res.ok) throw new Error(`regObs svarte med feil (${res.status}).`);
  const r: RawDetail = await res.json();
  return {
    id: r.RegId,
    hazardName: r.GeoHazardName,
    time: new Date(r.DtObsTime),
    observer: r.Observer?.NickName ?? "",
    place: r.ObsLocation?.Title ?? "",
    height: r.ObsLocation?.Height ?? undefined,
    images: (r.Attachments ?? [])
      .map((a) => ({ url: a.UrlFormats?.Large ?? a.UrlFormats?.Medium ?? "", caption: a.Comment || a.RegistrationName || "" }))
      .filter((a) => a.url),
    sections: (r.Summaries ?? []).map((s) => ({
      name: s.RegistrationName,
      facts: (s.Summaries ?? []).filter((f) => f.Value).map((f) => ({ label: f.Header, value: f.Value })),
    })),
  };
}

export const regobsUrl = (id: number) => `https://regobs.no/registration/${id}`;
