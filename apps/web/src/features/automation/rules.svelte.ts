/**
 * Client-side automation rules, evaluated against the live stores on
 * the screen that runs them (each dashboard screen applies its own —
 * navigation and toasts are inherently per-screen, so the toggles live
 * in this browser's localStorage; nothing else in the app keeps
 * per-screen preferences server-side either).
 *
 * Rules:
 * - A (outagePage): when the UPS goes on battery, jump to the UPS page
 *   once per outage and toast. If a drawer/modal is open the screen is
 *   not yanked — a toast is shown instead.
 * - B (alertToasts): a new unread alert-level notification shows a
 *   toast; clicking it opens the inbox.
 * - C (lowBatteryWarning): while on battery, dropping below 30%
 *   charge warns once per outage.
 */
import type { UpsStatus } from '@techshan/contracts/dashboard';
import { loadUpsStatus } from '../../services/ups-api';
import { notificationsStore } from '../notifications/notifications-store.svelte';
import { toasts } from './toasts.svelte';

export type RulePrefs = {
  outagePage: boolean;
  alertToasts: boolean;
  lowBatteryWarning: boolean;
};

export const ruleDescriptions: Record<keyof RulePrefs, { title: string; body: string }> = {
  outagePage: {
    title: 'Show the UPS page when mains fails',
    body: 'When the inverter switches to battery, this screen jumps to the UPS page once per outage.',
  },
  alertToasts: {
    title: 'Toast new alerts',
    body: 'When an alert notification arrives (for example from a webhook), show a toast. Tapping it opens the inbox.',
  },
  lowBatteryWarning: {
    title: 'Warn when the battery runs low',
    body: 'While on battery, warn once per outage when the charge drops below 30%.',
  },
};

const STORAGE_KEY = 'techshan.automationRules';
const DEFAULT_PREFS: RulePrefs = { outagePage: true, alertToasts: true, lowBatteryWarning: true };
export const LOW_BATTERY_WARN_PERCENT = 30;

function loadRulePrefs(): RulePrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<RulePrefs>;
    return {
      outagePage: parsed.outagePage !== false,
      alertToasts: parsed.alertToasts !== false,
      lowBatteryWarning: parsed.lowBatteryWarning !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

class RulePrefsStore {
  prefs = $state<RulePrefs>(loadRulePrefs());

  set(rule: keyof RulePrefs, enabled: boolean): void {
    this.prefs = { ...this.prefs, [rule]: enabled };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
    } catch { /* private mode etc. — the toggle still applies for this session */ }
  }
}

export const rulePrefs = new RulePrefsStore();

export type RulesCallbacks = {
  /** Navigate the dashboard (Rule A). */
  navigateToUps: () => void;
  /** True while a drawer/modal is open — Rule A must not yank the screen. */
  isBlocked: () => boolean;
};

const UPS_POLL_INTERVAL_MS = 5_000;

class RulesEngine {
  #timer: number | undefined;
  #started = false;
  #callbacks: RulesCallbacks | null = null;
  #unsubscribeAlert: (() => void) | null = null;
  #baselineKnown = false;
  #wasOnBattery = false;
  #outagePageHandled = false;
  #lowBatteryWarned = false;

  start(callbacks: RulesCallbacks): void {
    if (this.#started) return;
    this.#started = true;
    this.#callbacks = callbacks;
    this.#unsubscribeAlert = notificationsStore.onNewAlert((item) => {
      if (!rulePrefs.prefs.alertToasts) return;
      toasts.show({ title: item.title, body: item.body, level: 'alert', action: 'inbox' });
    });
    void this.#poll();
    this.#timer = window.setInterval(() => void this.#poll(), UPS_POLL_INTERVAL_MS);
  }

  stop(): void {
    if (!this.#started) return;
    this.#started = false;
    window.clearInterval(this.#timer);
    this.#unsubscribeAlert?.();
    this.#unsubscribeAlert = null;
    this.#callbacks = null;
  }

  async #poll(): Promise<void> {
    let status: UpsStatus;
    try {
      status = await loadUpsStatus();
    } catch {
      return; // keep the last known state; the next poll retries
    }
    const onBattery = status.state === 'on-battery' || status.state === 'low-battery';

    if (!this.#baselineKnown) {
      // First observation only establishes the baseline (same
      // convention as the server-side event detector): loading the
      // dashboard mid-outage must not fire the rules.
      this.#baselineKnown = true;
      this.#wasOnBattery = onBattery;
      this.#outagePageHandled = onBattery;
      this.#lowBatteryWarned = onBattery && (status.batteryChargePercent ?? 100) < LOW_BATTERY_WARN_PERCENT;
      return;
    }

    if (onBattery && !this.#wasOnBattery) {
      // A new outage begins.
      this.#outagePageHandled = false;
      this.#lowBatteryWarned = false;
      if (rulePrefs.prefs.outagePage && !this.#outagePageHandled) {
        this.#outagePageHandled = true;
        if (this.#callbacks && !this.#callbacks.isBlocked()) {
          this.#callbacks.navigateToUps();
          toasts.show({ title: 'Mains lost — showing UPS page', body: status.statusText, level: 'alert' });
        } else {
          toasts.show({ title: 'Mains power lost', body: status.statusText, level: 'alert', action: 'inbox' });
        }
      }
    }
    if (!onBattery && this.#wasOnBattery) {
      this.#outagePageHandled = false;
      this.#lowBatteryWarned = false;
    }
    this.#wasOnBattery = onBattery;

    if (onBattery && rulePrefs.prefs.lowBatteryWarning && !this.#lowBatteryWarned) {
      const charge = status.batteryChargePercent;
      if (charge !== null && charge < LOW_BATTERY_WARN_PERCENT) {
        this.#lowBatteryWarned = true;
        toasts.show({
          title: `UPS battery below ${LOW_BATTERY_WARN_PERCENT}%`,
          body: `Battery at ${charge}% while running on battery.`,
          level: 'alert',
        });
      }
    }
  }
}

export const rulesEngine = new RulesEngine();
