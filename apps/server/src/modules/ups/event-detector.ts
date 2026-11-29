/**
 * Edge detection for UPS status observations.
 *
 * `service.ts` already turns OB/LB flag transitions into outage events;
 * this module covers the rest of what the QS protocol reports (findings
 * report, /root/inverter-findings.md §1/§5): latched sag voltage, bypass /
 * AVR mode, battery-test (CAL) transitions, shutdown-pending (FSD)
 * transitions, and `ups.alarm` raise/clear.
 *
 * Pure and state-light: the caller keeps the previous snapshot plus the
 * sag "armed" flag between polls and persists whatever events come back.
 * The first observation after startup only establishes a baseline — it
 * never emits events (same convention as `detectTransition`).
 */
import type { UpsEvent, UpsStatus } from '@techshan/contracts/dashboard';

/** The slice of a status that event detection looks at. */
export type UpsSnapshot = {
  state: UpsStatus['state'];
  flags: UpsStatus['flags'];
  alarm: string | null;
  inputVoltage: number | null;
  inputFaultVoltage: number | null;
};

export type DetectedUpsEvent = { type: UpsEvent['type']; message: string };

export type UpsEventDetection = {
  events: DetectedUpsEvent[];
  /** Whether the sag detector is armed for the next episode. */
  sagArmed: boolean;
};

/** A fault latch below this (while online) counts as a voltage sag. */
export const SAG_THRESHOLD_VOLTS = 200;
/** The sag latch counts as reset once it is back within this of the input. */
export const SAG_REARM_MARGIN_VOLTS = 2;

type AvrMode = 'bypass' | 'trim' | 'boost';

function avrModeOf(flags: UpsStatus['flags']): AvrMode | null {
  if (flags.bypassActive) return 'bypass';
  return flags.avrMode;
}

const AVR_ENTERED_MESSAGE: Record<AvrMode, string> = {
  bypass: 'UPS is on bypass — the load is powered but not protected.',
  trim: 'AVR trim active — the UPS is bucking high mains voltage.',
  boost: 'AVR boost active — the UPS is boosting low mains voltage.',
};

/**
 * Compare two consecutive snapshots and describe the events between them.
 *
 * Sag handling: `input.voltage.fault` latches the worst input voltage
 * between driver polls and then resets to the current input voltage, so
 * a sag is one event per latch episode — the detector disarms when it
 * fires and re-arms only once the latch reads back near the live input.
 */
export function detectUpsEvents(
  prev: UpsSnapshot | null,
  next: UpsSnapshot,
  sagArmed: boolean,
): UpsEventDetection {
  if (prev === null) {
    return { events: [], sagArmed };
  }
  const events: DetectedUpsEvent[] = [];
  let armed = sagArmed;

  /* ------------------------------ voltage sag ----------------------------- */
  const fault = next.inputFaultVoltage;
  const input = next.inputVoltage;
  if (armed && next.state === 'online' && fault !== null && fault < SAG_THRESHOLD_VOLTS) {
    events.push({
      type: 'voltage-sag',
      message: `Voltage sag detected — mains dipped to ${fault.toFixed(1)} V (latched fault voltage).`,
    });
    armed = false;
  }
  if (!armed && fault !== null && input !== null && fault >= input - SAG_REARM_MARGIN_VOLTS) {
    armed = true;
  }

  /* ----------------------------- bypass / AVR ----------------------------- */
  const prevMode = avrModeOf(prev.flags);
  const nextMode = avrModeOf(next.flags);
  if (prevMode !== nextMode) {
    if (nextMode !== null) {
      events.push({ type: 'bypass', message: AVR_ENTERED_MESSAGE[nextMode] });
    } else if (prevMode !== null) {
      events.push({ type: 'bypass', message: 'Bypass/AVR cleared — the UPS is protecting the load again.' });
    }
  }

  /* ------------------------------ battery test ---------------------------- */
  if (!prev.flags.testInProgress && next.flags.testInProgress) {
    events.push({ type: 'self-test', message: 'Battery self-test started.' });
  } else if (prev.flags.testInProgress && !next.flags.testInProgress) {
    events.push({ type: 'self-test', message: 'Battery self-test finished.' });
  }

  /* ---------------------------- shutdown pending --------------------------- */
  if (!prev.flags.shutdownPending && next.flags.shutdownPending) {
    events.push({
      type: 'shutdown-pending',
      message: 'Shutdown pending — the UPS has set FSD and will cut the output.',
    });
  } else if (prev.flags.shutdownPending && !next.flags.shutdownPending) {
    events.push({ type: 'shutdown-pending', message: 'Shutdown pending cleared.' });
  }

  /* --------------------------------- alarm -------------------------------- */
  if (prev.alarm !== next.alarm) {
    if (next.alarm !== null) {
      events.push({ type: 'alarm', message: `UPS alarm raised: ${next.alarm}` });
    } else {
      events.push({ type: 'alarm', message: 'UPS alarm cleared.' });
    }
  }

  return { events, sagArmed: armed };
}
