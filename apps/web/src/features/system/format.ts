/** Display-formatting helpers for the server-monitoring components. */

export function fmtPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${Math.round(value)}%`;
}

/** 1234567 -> "1.2 MB", 512 -> "512 B" */
export function fmtBytes(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size >= 100 || unit === 0 ? Math.round(size) : Math.round(size * 10) / 10} ${units[unit]}`;
}

/** 1234567 -> "1.2 MB/s" */
export function fmtRate(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${fmtBytes(value)}/s`;
}

/** 90061 -> "1d 1h", 3725 -> "1h 2m", 45 -> "45s" */
export function fmtUptime(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined) return '—';
  const seconds = Math.floor(totalSeconds);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

/** Gauge colour: green under 60%, amber under 85%, red above. */
export function gaugeColor(percent: number | null | undefined): string {
  if (percent === null || percent === undefined) return 'rgba(255,255,255,.35)';
  if (percent >= 85) return '#f87171';
  if (percent >= 60) return '#fbbf24';
  return '#4ade80';
}
