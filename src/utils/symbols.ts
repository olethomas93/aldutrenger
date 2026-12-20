/** Turns a MET Norway symbol code (e.g. "lightrainshowers_day") into Norwegian text. */
export function describeSymbol(code: string): string {
  let base = code.replace(/_(day|night|polartwilight)$/, "");
  const fixed: Record<string, string> = {
    clearsky: "Klarvær",
    fair: "Lettskyet",
    partlycloudy: "Delvis skyet",
    cloudy: "Skyet",
    fog: "Tåke",
  };
  if (fixed[base]) return fixed[base];

  const thunder = base.endsWith("andthunder");
  base = base.replace(/andthunder$/, "");
  const showers = base.endsWith("showers");
  base = base.replace(/showers$/, "");

  let intensity: "light" | "heavy" | "" = "";
  const m = base.match(/^(lights?|heavy)(.*)$/);
  if (m) {
    intensity = m[1].startsWith("light") ? "light" : "heavy";
    base = m[2];
  }
  const noun: Record<string, string> = { rain: "regn", sleet: "sludd", snow: "snø" };
  const n = noun[base] ?? base;

  let text: string;
  if (showers) {
    const prefix = intensity === "light" ? "Lette " : intensity === "heavy" ? "Kraftige " : "";
    text = prefix ? `${prefix}${n}byger` : `${n.charAt(0).toUpperCase()}${n.slice(1)}byger`;
  } else {
    const prefix = intensity === "light" ? "Lett " : intensity === "heavy" ? "Kraftig " : "";
    text = prefix ? `${prefix}${n}` : `${n.charAt(0).toUpperCase()}${n.slice(1)}`;
  }
  return thunder ? `${text} og torden` : text;
}

export const symbolUrl = (code: string) => `/img/weather/${code}.svg`;
