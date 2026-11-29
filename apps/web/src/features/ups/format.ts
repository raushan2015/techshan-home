/** Small display-formatting helpers shared by the UPS components. */
import type { UpsStatus } from '@techshan/contracts/dashboard';

export function fmtNumber(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined ? '—' : value.toFixed(digits);
}

export function fmtInt(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : String(Math.round(value));
}

/** 402 -> "6h 42m", 45 -> "45m", null -> "—" */
export function fmtMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

/** 502 -> "8m 32s", 3725 -> "1h 2m" */
export function fmtDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined) return '—';
  const seconds = Math.round(totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${rest}s`;
  return `${rest}s`;
}

/**
 * Load watts are derived from the load percent, and this UPS only reports
 * whole percent — 1% is roughly 30 W — so while the output is live a 0%
 * reading really means "below the UPS's resolution", not zero draw.
 */
export function formatLoadWatts(status: Pick<UpsStatus, 'state' | 'loadPercent' | 'loadWatts'>): string {
  if (status.loadWatts === null || status.loadWatts === undefined) return '—';
  const outputActive =
    status.state === 'online' || status.state === 'on-battery' || status.state === 'low-battery';
  if (outputActive && (status.loadPercent ?? 0) === 0) return '<30 W';
  return `${fmtInt(status.loadWatts)} W`;
}

/**
 * The inverter latches the worst input voltage between polls in
 * `input.voltage.fault`. It is worth showing only when it tells us
 * something the live input doesn't: clearly below the current input, or
 * below 200 V while online (a sag the live reading already recovered
 * from). Returns the sag voltage to display, or null. Pure.
 */
export function sagVoltage(status: Pick<UpsStatus, 'state' | 'inputVoltage' | 'inputFaultVoltage'>): number | null {
  const fault = status.inputFaultVoltage;
  if (fault === null || fault === undefined) return null;
  if (status.inputVoltage !== null && status.inputVoltage !== undefined && fault < status.inputVoltage - 2) {
    return fault;
  }
  if (status.state === 'online' && fault < 200) return fault;
  return null;
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function fmtClock(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
