/**
 * Internal types for the UPS module.
 *
 * The wire/API shapes live in `@techshan/contracts/dashboard` (UpsStatus,
 * UpsSettings, ...). This file only holds types used between the module's
 * own files: raw NUT variables, stored history samples, and the persisted
 * settings/automation document.
 */
import type { UpsAutomation, UpsSettings } from '@techshan/contracts/dashboard';

/** Raw variable map returned by `LIST VAR` on upsd, e.g. { 'ups.status': 'OL' }. */
export type NutVars = Record<string, string>;

/** One history sample, stored as a single line in `ups-history.ndjson`. */
export type UpsHistorySample = {
  /** Epoch milliseconds. */
  time: number;
  inputVoltage: number | null;
  outputVoltage: number | null;
  loadPercent: number | null;
  batteryVoltage: number | null;
  batteryChargePercent: number | null;
  onBattery: boolean;
};

/** A pending shutdown/restart timer, persisted so it survives restarts. */
export type UpsActiveTimer = {
  kind: 'shutdown' | 'restart';
  /** NUT instant command issued when the timer expires. */
  command: 'shutdown.stayoff' | 'shutdown.return';
  /** ISO timestamp when the timer fires. */
  expiresAt: string;
};

/** The whole persisted document in `ups-settings.json`. */
export type UpsStoreDoc = {
  settings: UpsSettings;
  automation: UpsAutomation;
  activeTimer: UpsActiveTimer | null;
  /** Local date (YYYY-MM-DD) of the last scheduled self-test, to avoid repeats. */
  lastSelfTestDate: string | null;
};

export const defaultUpsSettings: UpsSettings = {
  lowBatteryThresholdPct: 20,
  autoShutdown: true,
  // Matches the NUT driver defaults reported by `upsc` for this inverter;
  // used to turn battery voltage into a charge estimate when the driver
  // does not report battery.charge directly.
  batteryVoltageLow: 41.6,
  batteryVoltageHigh: 52.0,
};

export const defaultUpsAutomation: UpsAutomation = {
  selfTest: { enabled: false, weekday: 0, time: '03:00' },
};

export function emptyUpsStoreDoc(): UpsStoreDoc {
  return {
    settings: { ...defaultUpsSettings },
    automation: { selfTest: { ...defaultUpsAutomation.selfTest } },
    activeTimer: null,
    lastSelfTestDate: null,
  };
}
