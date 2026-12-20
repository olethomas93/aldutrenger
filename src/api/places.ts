const API = "https://ws.geonorge.no/stedsnavn/v1/navn";

export interface Place {
  id: number;
  name: string;
  type: string;
  area: string;
  lat: number;
  lon: number;
}

interface RawPlace {
  stedsnummer: number;
  skrivemåte: string;
  navneobjekttype: string;
  kommuner?: { kommunenavn: string }[];
  fylker?: { fylkesnavn: string }[];
  representasjonspunkt: { nord: number; øst: number };
}

/** Searches the Norwegian place-name register (Kartverket). */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const q = new URLSearchParams({
    sok: `${query.trim()}*`,
    fuzzy: "true",
    treffPerSide: "12",
    side: "1",
    utkoordsys: "4258",
  });
  const res = await fetch(`${API}?${q}`, { signal });
  if (!res.ok) throw new Error(`Stedssøket svarte med feil (${res.status}).`);
  const json: { navn?: RawPlace[] } = await res.json();
  return (json.navn ?? []).map((p) => ({
    id: p.stedsnummer,
    name: p.skrivemåte,
    type: p.navneobjekttype,
    area: [p.kommuner?.[0]?.kommunenavn, p.fylker?.[0]?.fylkesnavn].filter(Boolean).join(", "),
    lat: p.representasjonspunkt.nord,
    lon: p.representasjonspunkt.øst,
  }));
}
