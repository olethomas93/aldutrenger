import L from "leaflet";

/** leaflet-velocity is a UMD script that expects a global `L`. Load it on demand. */
export async function loadVelocity(): Promise<typeof L & { velocityLayer: (opts: object) => L.Layer }> {
  (window as unknown as { L: typeof L }).L = L;
  await import("leaflet-velocity");
  await import("leaflet-velocity/dist/leaflet-velocity.css");
  return L as typeof L & { velocityLayer: (opts: object) => L.Layer };
}
