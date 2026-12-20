import { readonly, ref } from "vue";
import { fetchPlaceName } from "@/api/entur";

export interface Coords {
  lat: number;
  lon: number;
}

/** Used when the browser can't or won't share a position. */
const FALLBACK = { lat: 62.4722, lon: 6.1495, name: "Ålesund" };
const STORAGE_KEY = "friliv:place";

const coords = ref<Coords | null>(null);
const placeName = ref("");
const status = ref<"idle" | "locating" | "ready" | "fallback" | "chosen">("idle");
const error = ref<string | null>(null);
let pending: Promise<Coords> | null = null;

// met.no asks for at most 4 decimals.
const trim = (n: number) => Math.round(n * 1e4) / 1e4;

function restoreChosen(): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved && typeof saved.lat === "number" && typeof saved.lon === "number") {
      coords.value = { lat: saved.lat, lon: saved.lon };
      placeName.value = String(saved.name ?? "");
      status.value = "chosen";
      pending = Promise.resolve(coords.value);
      return true;
    }
  } catch {
    /* ignore broken storage */
  }
  return false;
}

/** Uses the device position. Clears any place the user picked by search. */
function locate(force = false): Promise<Coords> {
  if (pending && !force) return pending;
  localStorage.removeItem(STORAGE_KEY);
  status.value = "locating";
  error.value = null;

  pending = new Promise<Coords>((resolve) => {
    const fallback = (message: string) => {
      error.value = message;
      coords.value = { lat: FALLBACK.lat, lon: FALLBACK.lon };
      placeName.value = FALLBACK.name;
      status.value = "fallback";
      resolve(coords.value);
    };

    if (!("geolocation" in navigator)) {
      fallback("Nettleseren støtter ikke posisjon.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coords.value = { lat: trim(pos.coords.latitude), lon: trim(pos.coords.longitude) };
        status.value = "ready";
        resolve(coords.value);
        fetchPlaceName(coords.value)
          .then((name) => (placeName.value = name || "Din posisjon"))
          .catch(() => (placeName.value = "Din posisjon"));
      },
      (err) =>
        fallback(
          err.code === err.PERMISSION_DENIED
            ? "Du har ikke gitt tilgang til posisjon."
            : "Fant ikke posisjonen din.",
        ),
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 5 * 60_000 },
    );
  });
  return pending;
}

/** Shows data for a place picked in the search instead of the device position. */
function choosePlace(place: Coords & { name: string }) {
  coords.value = { lat: trim(place.lat), lon: trim(place.lon) };
  placeName.value = place.name;
  status.value = "chosen";
  error.value = null;
  pending = Promise.resolve(coords.value);
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...coords.value, name: place.name }));
}

export function useLocation() {
  if (status.value === "idle" && !restoreChosen()) locate();
  return {
    coords: readonly(coords),
    placeName: readonly(placeName),
    status: readonly(status),
    error: readonly(error),
    locate,
    choosePlace,
  };
}
