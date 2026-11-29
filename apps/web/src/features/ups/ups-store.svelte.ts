/**
 * Polling store for the UPS page. Refreshes status, history and events
 * together every 10 seconds while the page (or another consumer) has it
 * started; components just read the `$state` fields.
 */
import type { UpsEventsResponse, UpsHistory, UpsHistoryRange, UpsStatus } from '@techshan/contracts/dashboard';
import { loadUpsEvents, loadUpsHistory, loadUpsStatus } from '../../services/ups-api';

const REFRESH_INTERVAL_MS = 10_000;

class UpsStore {
  status = $state<UpsStatus | null>(null);
  history = $state<UpsHistory | null>(null);
  events = $state<UpsEventsResponse | null>(null);
  range = $state<UpsHistoryRange>('24h');
  error = $state<string | null>(null);

  #timer: number | undefined;
  #started = false;

  start(): void {
    if (this.#started) return;
    this.#started = true;
    void this.refresh();
    this.#timer = window.setInterval(() => void this.refresh(), REFRESH_INTERVAL_MS);
  }

  stop(): void {
    if (!this.#started) return;
    this.#started = false;
    window.clearInterval(this.#timer);
  }

  async refresh(): Promise<void> {
    try {
      const [status, history, events] = await Promise.all([
        loadUpsStatus(),
        loadUpsHistory(this.range),
        loadUpsEvents(),
      ]);
      this.status = status;
      this.history = history;
      this.events = events;
      this.error = null;
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not load UPS data.';
    }
  }

  async setRange(range: UpsHistoryRange): Promise<void> {
    this.range = range;
    try {
      this.history = await loadUpsHistory(range);
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not load UPS history.';
    }
  }
}

export const upsStore = new UpsStore();
