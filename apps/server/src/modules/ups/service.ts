/**
 * UPS service: polls upsd every second (an in-memory read on upsd's side,
 * so it costs the USB device nothing), keeps the latest status in memory,
 * records a history sample once a minute, and turns status transitions
 * into events and outage records (see event-detector.ts for the sag /
 * AVR / test / FSD / alarm edges). The automation scheduler is ticked
 * from the same loop (see automation.ts).
 */
import type {
  UpsEventsResponse,
  UpsHistory,
  UpsHistoryRange,
  UpsSettings,
  UpsStatus,
  UpsStatusFlags,
} from '@techshan/contracts/dashboard';
import { listVars } from './nut-client.js';
import { getActiveNutConfig, noteUpsConnectionFailure, noteUpsConnectionSuccess } from './connection.js';
import { detectUpsEvents, type UpsSnapshot } from './event-detector.js';
import {
  addUpsEvent,
  appendHistorySample,
  closeUpsOutage,
  loadUpsEvents,
  loadUpsStore,
  pruneHistory,
  readHistorySamples,
  startUpsOutage,
  updateOpenOutage,
} from './store.js';
import { tickAutomation } from './automation.js';
import { handleUpsTransition } from '../notifications/ups-bridge.js';
import type { NutVars, UpsHistorySample } from './types.js';

export const UPS_POLL_INTERVAL_MS = 1_000;
/** History is recorded far less often than the live poll: about one sample a minute. */
export const UPS_HISTORY_SAMPLE_INTERVAL_MS = 60_000;

/* ------------------------------ pure helpers ------------------------------ */

export function parseNutNumber(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Split a NUT status string like "OL BYPASS" into flags. Pure. */
export function statusFlags(status: string | undefined): string[] {
  return (status ?? '').split(/\s+/).filter(Boolean);
}

/**
 * Decode the NUT status tokens into the structured flags the API
 * exposes. The raw token list stays available as `statusFlags`; this is
 * the semantic view (findings report §1: BYPASS/TRIM/BOOST come from the
 * bypass status bit, CAL marks a running battery test, FSD a pending
 * shutdown, RB a replace-battery condition). Pure.
 */
export function parseUpsFlags(flags: string[]): UpsStatusFlags {
  return {
    bypassActive: flags.includes('BYPASS'),
    avrMode: flags.includes('TRIM') ? 'trim' : flags.includes('BOOST') ? 'boost' : null,
    testInProgress: flags.includes('CAL'),
    shutdownPending: flags.includes('FSD'),
    replaceBattery: flags.includes('RB'),
  };
}

export type UpsTransition = 'mains-lost' | 'mains-restored' | 'low-battery' | 'battery-ok';

/** Compare two flag sets and describe what changed. Pure. */
export function detectTransition(prev: string[] | null, next: string[]): UpsTransition[] {
  if (prev === null) return [];
  const transitions: UpsTransition[] = [];
  const wasOnBattery = prev.includes('OB');
  const isOnBattery = next.includes('OB');
  if (!wasOnBattery && isOnBattery) transitions.push('mains-lost');
  if (wasOnBattery && !isOnBattery) transitions.push('mains-restored');
  if (!prev.includes('LB') && next.includes('LB')) transitions.push('low-battery');
  if (prev.includes('LB') && !next.includes('LB') && !isOnBattery) transitions.push('battery-ok');
  return transitions;
}

/**
 * Charge estimate from battery voltage, using the configured low/high
 * voltages (the same defaults NUT itself uses for this driver). Pure.
 */
export function estimateChargePercent(batteryVoltage: number | null, settings: UpsSettings): number | null {
  if (batteryVoltage === null) return null;
  const span = settings.batteryVoltageHigh - settings.batteryVoltageLow;
  if (span <= 0) return null;
  return Math.round(Math.min(100, Math.max(0, ((batteryVoltage - settings.batteryVoltageLow) / span) * 100)));
}

/**
 * Rough runtime estimate. Heuristic: a healthy 48 V bank at 100% charge
 * and 50% load runs about 120 minutes; scale inversely with load
 * (floored at 10% so an idle UPS does not claim days) and cap at 12 h.
 * This is an estimate only — the USB protocol exposes no capacity data.
 */
export function estimateRuntimeMinutes(chargePercent: number | null, loadPercent: number | null): number | null {
  if (chargePercent === null) return null;
  const load = Math.max(loadPercent ?? 0, 10);
  const minutes = (chargePercent / 100) * 120 * (50 / load);
  return Math.round(Math.min(Math.max(minutes, 0), 720));
}

function statusPresentation(flags: string[]): { state: UpsStatus['state']; statusText: string } {
  if (flags.includes('FSD')) return { state: 'low-battery', statusText: 'Forced Shutdown in Progress' };
  if (flags.includes('LB') && flags.includes('OB')) return { state: 'low-battery', statusText: 'On Battery — Low Battery' };
  if (flags.includes('OB')) return { state: 'on-battery', statusText: 'On Battery — Mains Lost' };
  if (flags.includes('LB')) return { state: 'low-battery', statusText: 'Low Battery' };
  if (flags.includes('OFF')) return { state: 'unavailable', statusText: 'UPS Off' };
  if (flags.includes('OL') && flags.includes('BYPASS')) return { state: 'online', statusText: 'Online — Bypass' };
  if (flags.includes('OL')) return { state: 'online', statusText: 'Online — Mains Present' };
  return { state: 'online', statusText: flags.length ? `Status: ${flags.join(' ')}` : 'Online' };
}

/** Build the API status object from raw NUT variables. Pure. */
export function buildUpsStatus(vars: NutVars | null, settings: UpsSettings, updatedAt: string | null): UpsStatus {
  if (vars === null) {
    return {
      state: 'unavailable',
      statusFlags: [],
      statusText: 'UPS Unavailable',
      flags: parseUpsFlags([]),
      alarm: null,
      inputVoltage: null,
      inputFaultVoltage: null,
      outputVoltage: null,
      outputFrequency: null,
      loadPercent: null,
      loadWatts: null,
      vaRating: null,
      batteryVoltage: null,
      batteryChargePercent: null,
      batteryVoltageNominal: null,
      beeperStatus: null,
      estimatedRuntimeMinutes: null,
      autoShutdownArmed: settings.autoShutdown,
      updatedAt,
    };
  }

  const flags = statusFlags(vars['ups.status']);
  const { state, statusText } = statusPresentation(flags);
  const batteryVoltage = parseNutNumber(vars['battery.voltage']);
  const reportedCharge = parseNutNumber(vars['battery.charge']);
  const charge = reportedCharge !== null ? Math.round(reportedCharge) : estimateChargePercent(batteryVoltage, settings);
  const loadPercent = parseNutNumber(vars['ups.load']);
  const outputVoltageNominal = parseNutNumber(vars['output.voltage.nominal']);
  const outputCurrentNominal = parseNutNumber(vars['output.current.nominal']);
  const vaRating = outputVoltageNominal !== null && outputCurrentNominal !== null
    ? Math.round(outputVoltageNominal * outputCurrentNominal)
    : null;
  const loadWatts = loadPercent !== null && vaRating !== null ? Math.round((loadPercent / 100) * vaRating) : null;

  return {
    state,
    statusFlags: flags,
    statusText,
    flags: parseUpsFlags(flags),
    alarm: vars['ups.alarm'] ?? null,
    inputVoltage: parseNutNumber(vars['input.voltage']),
    inputFaultVoltage: parseNutNumber(vars['input.voltage.fault']),
    outputVoltage: parseNutNumber(vars['output.voltage']),
    outputFrequency: parseNutNumber(vars['output.frequency']),
    loadPercent,
    loadWatts,
    vaRating,
    batteryVoltage,
    batteryChargePercent: charge,
    batteryVoltageNominal: parseNutNumber(vars['battery.voltage.nominal']),
    beeperStatus: vars['ups.beeper.status'] ?? null,
    estimatedRuntimeMinutes: estimateRuntimeMinutes(charge, loadPercent),
    autoShutdownArmed: settings.autoShutdown,
    updatedAt,
  };
}

/** Average samples into time buckets for the history chart. Pure. */
export function downsampleSamples(samples: UpsHistorySample[], bucketMs: number): UpsHistory['points'] {
  const buckets = new Map<number, UpsHistorySample[]>();
  for (const sample of samples) {
    const bucketStart = Math.floor(sample.time / bucketMs) * bucketMs;
    const list = buckets.get(bucketStart) ?? [];
    list.push(sample);
    buckets.set(bucketStart, list);
  }
  const average = (values: Array<number | null>): number | null => {
    const present = values.filter((value): value is number => value !== null);
    if (!present.length) return null;
    return Math.round((present.reduce((sum, value) => sum + value, 0) / present.length) * 10) / 10;
  };
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([bucketStart, bucketSamples]) => ({
      time: new Date(bucketStart).toISOString(),
      inputVoltage: average(bucketSamples.map((sample) => sample.inputVoltage)),
      outputVoltage: average(bucketSamples.map((sample) => sample.outputVoltage)),
      loadPercent: average(bucketSamples.map((sample) => sample.loadPercent)),
      batteryVoltage: average(bucketSamples.map((sample) => sample.batteryVoltage)),
      batteryChargePercent: average(bucketSamples.map((sample) => sample.batteryChargePercent)),
    }));
}

/* ------------------------------- polling ---------------------------------- */

let currentStatus: UpsStatus | null = null;
let previousFlags: string[] | null = null;
let previousSnapshot: UpsSnapshot | null = null;
let sagArmed = true;
let openOutageMinVoltage: number | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let lastPruneAt = 0;
let lastHistorySampleAt = 0;
let polling = false;

async function handleTransitions(transitions: UpsTransition[], status: UpsStatus, onError: (error: unknown) => void = () => {}): Promise<void> {
  for (const transition of transitions) {
    if (transition === 'mains-lost') {
      await startUpsOutage();
      openOutageMinVoltage = status.batteryVoltage;
      await addUpsEvent('mains-lost', 'Mains power lost — running on battery.');
      await handleUpsTransition('mains-lost', 'Mains power lost — running on battery.').catch(onError);
    } else if (transition === 'mains-restored') {
      const closed = await closeUpsOutage();
      openOutageMinVoltage = null;
      const restoredMessage = closed?.durationSeconds != null
        ? `Mains power restored after ${closed.durationSeconds}s on battery.`
        : 'Mains power restored.';
      await addUpsEvent('mains-restored', restoredMessage);
      await handleUpsTransition('mains-restored', restoredMessage).catch(onError);
    } else if (transition === 'low-battery') {
      await addUpsEvent('low-battery', 'Battery is low — auto-shutdown may follow if mains does not return.');
    } else if (transition === 'battery-ok') {
      await addUpsEvent('battery-ok', 'Battery recovered to a safe level.');
    }
  }
}

export async function pollUpsOnce(onError: (error: unknown) => void = () => {}): Promise<UpsStatus> {
  if (polling) return getCachedUpsStatus();
  polling = true;
  try {
    const { settings } = await loadUpsStore();
    let vars: NutVars | null = null;
    try {
      vars = await listVars(getActiveNutConfig());
      noteUpsConnectionSuccess();
    } catch (error) {
      noteUpsConnectionFailure(error);
      onError(error);
    }
    const now = new Date();
    const status = buildUpsStatus(vars, settings, vars ? now.toISOString() : (currentStatus?.updatedAt ?? null));
    const flags = vars ? statusFlags(vars['ups.status']) : previousFlags ?? [];

    if (vars) {
      const transitions = detectTransition(previousFlags, flags);
      await handleTransitions(transitions, status, onError);
      previousFlags = flags;

      const snapshot: UpsSnapshot = {
        state: status.state,
        flags: status.flags,
        alarm: status.alarm,
        inputVoltage: status.inputVoltage,
        inputFaultVoltage: status.inputFaultVoltage,
      };
      const detection = detectUpsEvents(previousSnapshot, snapshot, sagArmed);
      sagArmed = detection.sagArmed;
      previousSnapshot = snapshot;
      for (const event of detection.events) {
        await addUpsEvent(event.type, event.message);
      }

      if (flags.includes('OB') && status.batteryVoltage !== null) {
        if (openOutageMinVoltage === null || status.batteryVoltage < openOutageMinVoltage) {
          openOutageMinVoltage = status.batteryVoltage;
          await updateOpenOutage({ minBatteryVoltage: openOutageMinVoltage });
        }
      }

      if (now.getTime() - lastHistorySampleAt >= UPS_HISTORY_SAMPLE_INTERVAL_MS) {
        lastHistorySampleAt = now.getTime();
        await appendHistorySample({
          time: now.getTime(),
          inputVoltage: status.inputVoltage,
          outputVoltage: status.outputVoltage,
          loadPercent: status.loadPercent,
          batteryVoltage: status.batteryVoltage,
          batteryChargePercent: status.batteryChargePercent,
          onBattery: flags.includes('OB'),
        });
      }

      if (now.getTime() - lastPruneAt > 60 * 60 * 1000) {
        lastPruneAt = now.getTime();
        await pruneHistory(now.getTime()).catch(onError);
      }
    }

    currentStatus = status;
    await tickAutomation(new Date()).catch(onError);
    return status;
  } finally {
    polling = false;
  }
}

export function getCachedUpsStatus(): UpsStatus {
  if (currentStatus) return currentStatus;
  return buildUpsStatus(null, { lowBatteryThresholdPct: 20, autoShutdown: true, batteryVoltageLow: 41.6, batteryVoltageHigh: 52 }, null);
}

export async function getUpsStatus(): Promise<UpsStatus> {
  if (currentStatus) return currentStatus;
  return pollUpsOnce();
}

export function startUpsPollingLoop(onError: (error: unknown) => void = () => {}): void {
  if (pollTimer) return;
  void pollUpsOnce(onError);
  pollTimer = setInterval(() => { void pollUpsOnce(onError); }, UPS_POLL_INTERVAL_MS);
}

export function stopUpsPollingLoop(): void {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

/* ------------------------------- queries ----------------------------------- */

const RANGE_CONFIG: Record<UpsHistoryRange, { windowMs: number; bucketMs: number }> = {
  '24h': { windowMs: 24 * 60 * 60 * 1000, bucketMs: 5 * 60 * 1000 },
  '7d': { windowMs: 7 * 24 * 60 * 60 * 1000, bucketMs: 30 * 60 * 1000 },
  '30d': { windowMs: 30 * 24 * 60 * 60 * 1000, bucketMs: 2 * 60 * 60 * 1000 },
};

export async function getUpsHistory(range: UpsHistoryRange): Promise<UpsHistory> {
  const config = RANGE_CONFIG[range];
  const samples = await readHistorySamples(Date.now() - config.windowMs);
  return { range, points: downsampleSamples(samples, config.bucketMs) };
}

export async function getUpsEvents(): Promise<UpsEventsResponse> {
  const doc = await loadUpsEvents();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const outagesThisMonth = doc.outages.filter((outage) => new Date(outage.startedAt).getTime() >= monthStart).length;
  const totalBackupSeconds = doc.outages.reduce((sum, outage) => {
    if (outage.durationSeconds !== null) return sum + outage.durationSeconds;
    return sum + Math.max(0, Math.round((now.getTime() - new Date(outage.startedAt).getTime()) / 1000));
  }, 0);
  return {
    events: doc.events,
    outages: doc.outages,
    stats: {
      totalOutages: doc.outages.length,
      outagesThisMonth,
      lastOutageAt: doc.outages[0]?.startedAt ?? null,
      totalBackupSeconds,
    },
  };
}
