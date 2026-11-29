/** Small shared formatting helpers for widget cards. */

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Seconds → `MM:SS`, or `H:MM:SS` once an hour is reached. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours > 0
    ? `${hours}:${pad2(minutes)}:${pad2(rest)}`
    : `${pad2(minutes)}:${pad2(rest)}`;
}

/** Milliseconds → `MM:SS.t` stopwatch readout. */
export function formatStopwatch(elapsedMs: number): string {
  const totalTenths = Math.floor(elapsedMs / 100);
  const tenths = totalTenths % 10;
  const seconds = Math.floor(totalTenths / 10) % 60;
  const minutes = Math.floor(totalTenths / 600);
  return `${pad2(minutes)}:${pad2(seconds)}.${tenths}`;
}

/** ISO timestamp → "xh ym ago" / "xm ago" / "just now". */
export function timeAgo(iso: string | null, now: Date = new Date()): string {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const minutes = Math.max(0, Math.round((now.getTime() - then) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** ISO timestamp → local "HH:MM" for "edited" lines. */
export function formatTimeOfDay(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
}
