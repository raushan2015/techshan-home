/**
 * Polling store for the Server page. Refreshes stats and the Docker
 * container list together every 5 seconds while started; components
 * just read the `$state` fields.
 */
import type {
  SystemDockerResponse,
  SystemHistoryPoint,
  SystemStats,
} from '@techshan/contracts/dashboard';
import {
  loadDockerContainers,
  loadSystemStats,
  runDockerAction,
  type SystemDockerAction,
} from '../../services/system-api';

const REFRESH_INTERVAL_MS = 5_000;

class SystemStore {
  stats = $state<SystemStats | null>(null);
  history = $state<SystemHistoryPoint[]>([]);
  docker = $state<SystemDockerResponse | null>(null);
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
      const [statsResponse, docker] = await Promise.all([
        loadSystemStats(),
        loadDockerContainers().catch(() => this.docker),
      ]);
      this.stats = statsResponse.current;
      this.history = statsResponse.history;
      if (docker) this.docker = docker;
      this.error = null;
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not load server data.';
    }
  }

  /** Run a Docker action; the response is the refreshed list. */
  async dockerAction(id: string, action: SystemDockerAction['action']): Promise<SystemDockerResponse> {
    const result = await runDockerAction(id, action);
    this.docker = result;
    return result;
  }
}

export const systemStore = new SystemStore();
