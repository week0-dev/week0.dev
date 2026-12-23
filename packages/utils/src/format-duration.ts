export function formatDuration(minutes: number | undefined): string {
  if (minutes === undefined) return "-";
  if (minutes < 60) return `~${minutes}m`;
  const hours = Math.round(minutes / 60);
  return `~${hours}h`;
}
