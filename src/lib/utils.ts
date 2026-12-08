import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const TASHKENT_TZ = "Asia/Tashkent";

export function formatDateTime(
  ms: number | null | undefined,
  locale: string = "en",
  timeZone: string = TASHKENT_TZ
): string {
  if (!ms) return "—";
  return new Intl.DateTimeFormat(locale === "uz" ? "uz-Latn-UZ" : "en-GB", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

export function formatDate(
  ms: number | null | undefined,
  locale: string = "en",
  timeZone: string = TASHKENT_TZ
): string {
  if (!ms) return "—";
  return new Intl.DateTimeFormat(locale === "uz" ? "uz-Latn-UZ" : "en-GB", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
  }).format(new Date(ms));
}

export function formatBand(band: number | null | undefined): string {
  if (band === null || band === undefined) return "—";
  return band.toFixed(1);
}
