import type { Coords } from "@/composables/useLocation";

const HEADERS = { "ET-Client-Name": "friliv-app", "Content-Type": "application/json" };
const GRAPHQL = "https://api.entur.io/journey-planner/v3/graphql";
const GEOCODER = "https://api.entur.io/geocoder/v1/reverse";

export type TransportMode = "bus" | "tram" | "rail" | "metro" | "water" | "air" | "coach" | string;

export interface Departure {
  time: Date;
  realtime: boolean;
  destination: string;
  line: string;
  mode: TransportMode;
}
export interface Stop {
  id: string;
  name: string;
  distance: number;
  departures: Departure[];
}

const QUERY = `query($lat: Float!, $lon: Float!) {
  nearest(latitude: $lat, longitude: $lon, maximumDistance: 2000, filterByPlaceTypes: [stopPlace], first: 12) {
    edges { node { distance place { ... on StopPlace {
      id name
      estimatedCalls(numberOfDepartures: 4, timeRange: 7200) {
        expectedDepartureTime realtime
        destinationDisplay { frontText }
        serviceJourney { line { publicCode transportMode } }
      }
    } } } }
  }
}`;

interface RawCall {
  expectedDepartureTime: string;
  realtime: boolean;
  destinationDisplay: { frontText: string };
  serviceJourney: { line: { publicCode: string | null; transportMode: string } };
}

export async function fetchDepartures({ lat, lon }: Coords): Promise<Stop[]> {
  const res = await fetch(GRAPHQL, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({ query: QUERY, variables: { lat, lon } }),
  });
  if (!res.ok) throw new Error(`Entur svarte med feil (${res.status}).`);
  const json = await res.json();
  const edges: Array<{ node: { distance: number; place: { id: string; name: string; estimatedCalls: RawCall[] } | null } }> =
    json.data?.nearest?.edges ?? [];

  const seen = new Set<string>();
  return edges
    .filter((e) => e.node.place && e.node.place.estimatedCalls.length > 0)
    .filter((e) => (seen.has(e.node.place!.name) ? false : seen.add(e.node.place!.name)))
    .slice(0, 6)
    .map(({ node }) => ({
      id: node.place!.id,
      name: node.place!.name,
      distance: node.distance,
      departures: node.place!.estimatedCalls.map((c) => ({
        time: new Date(c.expectedDepartureTime),
        realtime: c.realtime,
        destination: c.destinationDisplay.frontText,
        line: c.serviceJourney.line.publicCode ?? "",
        mode: c.serviceJourney.line.transportMode,
      })),
    }));
}

export async function fetchPlaceName({ lat, lon }: Coords): Promise<string> {
  const q = new URLSearchParams({
    "point.lat": String(lat),
    "point.lon": String(lon),
    size: "1",
    layers: "address",
  });
  const res = await fetch(`${GEOCODER}?${q}`, { headers: { "ET-Client-Name": HEADERS["ET-Client-Name"] } });
  if (!res.ok) return "";
  const json = await res.json();
  const p = json.features?.[0]?.properties;
  return p?.locality ?? p?.county ?? "";
}
