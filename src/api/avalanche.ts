import type { Coords } from "@/composables/useLocation";

const API =
  "https://api01.nve.no/hydrology/forecast/avalanche/v6.3.0/api/AvalancheWarningByCoordinates/Detail";

export interface AvalancheProblem {
  type: string;
  cause: string;
  description: string;
  expositions: string;
  height: number;
}

export interface AvalancheWarning {
  date: Date;
  region: string;
  level: number;
  levelName: string;
  mainText: string;
  danger: string;
  snowSurface: string;
  problems: AvalancheProblem[];
}

interface RawProblem {
  AvalancheProblemTypeName: string;
  AvalCauseName: string;
  TriggerSenitivityPropagationDestuctiveSizeText: string;
  ValidExpositions: string;
  ExposedHeight1: number;
}

export const DANGER_LABELS = ["Ikke vurdert", "Liten", "Moderat", "Betydelig", "Stor", "Meget stor"];

export async function fetchAvalanche({ lat, lon }: Coords): Promise<AvalancheWarning[]> {
  const res = await fetch(`${API}/${lat}/${lon}/1`);
  if (!res.ok) throw new Error(`Skredvarslingen svarte med feil (${res.status}).`);
  const json: Array<Record<string, unknown>> = await res.json();
  return json.map((w) => {
    const level = Number(w.DangerLevel) || 0;
    return {
      date: new Date(w.ValidFrom as string),
      region: w.RegionName as string,
      level,
      levelName: DANGER_LABELS[level] ?? "",
      mainText: (w.MainText as string) ?? "",
      danger: (w.AvalancheDanger as string) ?? "",
      snowSurface: (w.SnowSurface as string) ?? "",
      problems: ((w.AvalancheProblems as RawProblem[] | null) ?? []).map((p) => ({
        type: p.AvalancheProblemTypeName,
        cause: p.AvalCauseName,
        description: p.TriggerSenitivityPropagationDestuctiveSizeText,
        expositions: p.ValidExpositions,
        height: p.ExposedHeight1,
      })),
    };
  });
}
