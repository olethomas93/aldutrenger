/**
 * Wind on a regular grid for the map, from Open-Meteo (which uses MET Norway's
 * Nordic model for Norway). One request covers the whole grid.
 */
const API = "https://api.open-meteo.com/v1/forecast";

export interface Box {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** leaflet-velocity's GRIB-like JSON: one record for U, one for V. */
export type VelocityData = {
  header: Record<string, number | string>;
  data: number[];
}[];

export async function fetchWindGrid(box: Box, n = 12): Promise<VelocityData> {
  const dx = (box.east - box.west) / (n - 1);
  const dy = (box.north - box.south) / (n - 1);
  const lats: string[] = [];
  const lons: string[] = [];
  // Row-major from the north-west corner, as leaflet-velocity expects.
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      lats.push((box.north - j * dy).toFixed(3));
      lons.push((box.west + i * dx).toFixed(3));
    }
  }
  const q = new URLSearchParams({
    latitude: lats.join(","),
    longitude: lons.join(","),
    current: "wind_speed_10m,wind_direction_10m",
    wind_speed_unit: "ms",
  });
  const res = await fetch(`${API}?${q}`);
  if (!res.ok) throw new Error(`Vindtjenesten svarte med feil (${res.status}).`);
  const json = await res.json();
  const rows: { current: { wind_speed_10m: number; wind_direction_10m: number; time: string } }[] = Array.isArray(json)
    ? json
    : [json];

  const u: number[] = [];
  const v: number[] = [];
  for (const r of rows) {
    const speed = r.current.wind_speed_10m ?? 0;
    // Direction is where the wind comes FROM.
    const rad = ((r.current.wind_direction_10m ?? 0) * Math.PI) / 180;
    u.push(-speed * Math.sin(rad));
    v.push(-speed * Math.cos(rad));
  }

  const header = {
    nx: n,
    ny: n,
    lo1: box.west,
    la1: box.north,
    lo2: box.east,
    la2: box.south,
    dx,
    dy,
    parameterCategory: 2,
    refTime: rows[0]?.current.time ?? new Date().toISOString(),
  };
  return [
    { header: { ...header, parameterNumber: 2, parameterUnit: "m.s-1" }, data: u },
    { header: { ...header, parameterNumber: 3, parameterUnit: "m.s-1" }, data: v },
  ];
}
