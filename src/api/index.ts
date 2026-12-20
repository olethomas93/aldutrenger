import { cached } from "./cache";
import { fetchForecast } from "./weather";
import { fetchTide } from "./tide";
import { fetchAvalanche } from "./avalanche";
import { fetchDepartures } from "./entur";
import { fetchAurora } from "./aurora";
import { fetchObservationsNear } from "./regobs";
import { fetchSalmonOverview } from "./salmon";
import { fetchLatestFill } from "./reservoir";
import { fetchWaves } from "./barentswatch";
import { fetchWebcams } from "./webcams";
import { fetchPriceNow } from "./energy";

const MIN = 60_000;

export const getForecast = cached(fetchForecast, 10 * MIN);
export const getTide = cached(fetchTide, 5 * MIN);
export const getAvalanche = cached(fetchAvalanche, 15 * MIN);
export const getDepartures = cached(fetchDepartures, 20_000);
export const getAurora = cached(fetchAurora, 15 * MIN);
export const getObservations = cached((c) => fetchObservationsNear(c), 10 * MIN);
export const getSalmon = cached(fetchSalmonOverview, 30 * MIN);
export const getLatestFill = cached(() => fetchLatestFill(), 60 * MIN);
export const getWaves = cached(fetchWaves, 30 * MIN);
export const getWebcams = cached(fetchWebcams, 8 * MIN);
export const getPriceNow = cached(fetchPriceNow, 15 * MIN);
