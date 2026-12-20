const LOCALE = "nb-NO";

export const formatTime = (d: Date) =>
  d.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" });

export const formatHour = (d: Date) =>
  d.toLocaleTimeString(LOCALE, { hour: "2-digit" });

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function relativeDay(d: Date, long = false): string {
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  if (dayKey(d) === dayKey(today)) return "I dag";
  if (dayKey(d) === dayKey(tomorrow)) return "I morgen";
  const s = d.toLocaleDateString(LOCALE, {
    weekday: long ? "long" : "short",
    ...(long ? { day: "numeric", month: "long" } : {}),
  });
  return s.charAt(0).toUpperCase() + s.slice(1).replace(".", "");
}

export function minutesUntil(d: Date): number {
  return Math.round((d.getTime() - Date.now()) / 60000);
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return "God natt";
  if (h < 10) return "God morgen";
  if (h < 18) return "God dag";
  return "God kveld";
}

export const round = (n: number) => Math.round(n).toString().replace("-", "−");

const DIRS = ["N", "NØ", "Ø", "SØ", "S", "SV", "V", "NV"];
export const windDirection = (deg: number) => DIRS[Math.round(deg / 45) % 8];

export function errorMessage(e: unknown): string {
  if (e instanceof TypeError) return "Fikk ikke kontakt med tjenesten. Sjekk nettforbindelsen.";
  if (e instanceof Error) return e.message;
  return "Noe gikk galt.";
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km < 10 ? km.toFixed(1).replace(".", ",") : Math.round(km)} km`;
}
