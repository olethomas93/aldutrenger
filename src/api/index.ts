import { cached } from "./cache";
import { fetchForecast } from "./weather";
import { fetchTide } from "./tide";
import { fetchAvalanche } from "./avalanche";
import { fetchDepartures } from "./entur";

const MIN = 60_000;

export const getForecast = cached(fetchForecast, 10 * MIN);
export const getTide = cached(fetchTide, 5 * MIN);
export const getAvalanche = cached(fetchAvalanche, 15 * MIN);
export const getDepartures = cached(fetchDepartures, 20_000);
