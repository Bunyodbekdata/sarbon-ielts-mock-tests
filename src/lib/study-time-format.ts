export type StudyCategory = "mock" | "practice" | "review" | "general";

export function formatStudyDuration(
  totalSeconds: number,
  locale: string = "en"
): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const totalMinutes = Math.floor(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  if (locale === "uz") {
    if (hours > 0 && mins > 0) return `${hours}s ${mins}daq`;
    if (hours > 0) return `${hours}s`;
    if (totalMinutes > 0) return `${totalMinutes} daq`;
    return safe > 0 ? "< 1 daq" : "0 daq";
  }

  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  if (totalMinutes > 0) return `${totalMinutes}m`;
  return safe > 0 ? "< 1m" : "0m";
}
