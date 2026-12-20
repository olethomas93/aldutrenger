// Fetches all mountain huts in Norway from OpenStreetMap (Overpass) and writes
// a compact file the map loads at runtime. Run with: npm run update:cabins
//
// Output rows: [name, lat, lon, flags, ele, beds, operator, url]
// flags: 1 = staffed/self-service tourist hut (alpine_hut), 2 = DNT
import { writeFile, mkdir } from "node:fs/promises";

const ENDPOINT = "https://overpass-api.de/api/interpreter";
const QUERY = `[out:json][timeout:300];
area["ISO3166-1"="NO"][admin_level=2]->.no;
(
  nwr["tourism"="alpine_hut"]["name"](area.no);
  nwr["tourism"="wilderness_hut"]["name"](area.no);
);
out center tags;`;

const DNT_OPERATOR = /turistforening|turlag|\bdnt\b|den norske turist/i;
const num = (v) => {
  const n = parseFloat(v ?? "");
  return Number.isFinite(n) ? Math.round(n) : null;
};

async function fetchWithRetry(attempts = 6) {
  for (let i = 1; i <= attempts; i++) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "User-Agent": "friliv-app/2.0 (cabin export)" },
      body: new URLSearchParams({ data: QUERY }),
    });
    if (res.ok) return res.json();
    const wait = 2 ** i * 5;
    console.warn(`Overpass svarte ${res.status}, prøver igjen om ${wait} s (${i}/${attempts})`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
  throw new Error("Overpass svarte ikke. Prøv igjen senere.");
}

const json = await fetchWithRetry();
const seen = new Set();
const rows = [];
for (const e of json.elements) {
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  const t = e.tags ?? {};
  if (lat === undefined || lon === undefined || !t.name) continue;
  // The same hut is sometimes mapped both as a point and as a building outline.
  const key = `${t.name}|${lat.toFixed(2)}|${lon.toFixed(2)}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const operator = t.operator ?? t.owner ?? null;
  const url = [t.website, t.url, t["contact:website"]].find((u) => u && /^https?:\/\//.test(u)) ?? null;
  const flags = (t.tourism === "alpine_hut" ? 1 : 0) | (DNT_OPERATOR.test(operator ?? "") ? 2 : 0);
  rows.push([t.name, +lat.toFixed(5), +lon.toFixed(5), flags, num(t.ele), num(t.beds ?? t.capacity), operator, url]);
}

rows.sort((a, b) => a[1] - b[1]);
await mkdir("public/data", { recursive: true });
await writeFile(
  "public/data/cabins.json",
  JSON.stringify({ updated: json.osm3s?.timestamp_osm_base ?? new Date().toISOString(), cabins: rows }),
);
const dnt = rows.filter((r) => r[3] & 2).length;
console.log(`Skrev ${rows.length} hytter (${dnt} DNT) til public/data/cabins.json`);
