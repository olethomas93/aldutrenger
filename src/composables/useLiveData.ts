import { onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { useLocation, type Coords } from "./useLocation";
import { errorMessage } from "@/utils/format";

/**
 * Loads data for the user's position, reloads when the position changes,
 * and optionally refreshes on an interval.
 */
export function useLiveData<T>(loader: (c: Coords) => Promise<T>, refreshMs?: number) {
  const { coords, locate } = useLocation();
  const data = shallowRef<T | null>(null);
  const error = ref<string | null>(null);
  const loading = ref(true);
  const updated = ref<Date | null>(null);

  async function load(silent = false) {
    if (!silent) loading.value = true;
    try {
      const c = coords.value ?? (await locate());
      data.value = await loader(c);
      error.value = null;
      updated.value = new Date();
    } catch (e) {
      if (!silent || !data.value) error.value = errorMessage(e);
    } finally {
      loading.value = false;
    }
  }

  watch(coords, (n, o) => {
    if (n && o && (n.lat !== o.lat || n.lon !== o.lon)) load();
  });

  let timer: number | undefined;
  onMounted(() => {
    load();
    if (refreshMs) timer = window.setInterval(() => load(true), refreshMs);
  });
  onUnmounted(() => clearInterval(timer));

  return { data, error, loading, updated, reload: () => load() };
}
