import type { Coords } from "@/composables/useLocation";

/** Memoizes a position-based loader for `ttlMs`, so views that share data don't refetch. */
export function cached<T>(loader: (c: Coords) => Promise<T>, ttlMs: number) {
  const store = new Map<string, { at: number; value: Promise<T> }>();
  return (c: Coords): Promise<T> => {
    const key = `${c.lat},${c.lon}`;
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;
    const value = loader(c);
    store.set(key, { at: Date.now(), value });
    value.catch(() => store.delete(key));
    return value;
  };
}
