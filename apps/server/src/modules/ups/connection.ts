/**
 * The active UPS connection: the single holder every consumer (poll loop,
 * controls, device settings) reads its NUT config from, so a settings save
 * can swap the endpoint live without restarting the app.
 *
 * State machine: `connecting` after boot and after every save, then the
 * poll loop reports each attempt's outcome through
 * noteUpsConnectionSuccess / noteUpsConnectionFailure, which move the state
 * to `connected` / `disconnected` (keeping the last error for the UI).
 */
import type { UpsConnection, UpsConnectionState, UpsConnectionUpdate } from '@techshan/contracts/dashboard';
import type { NutConfig } from './nut-client.js';
import {
  connectionSettingsFromEnv,
  loadConnectionSettings,
  resolveNutConfig,
  saveConnectionSettings,
  validateConnectionUpdate,
  type UpsConnectionSettings,
} from './connection-settings.js';

let activeSettings: UpsConnectionSettings = connectionSettingsFromEnv();
let activeConfig: NutConfig = resolveNutConfig(activeSettings);
let connectionState: UpsConnectionState = 'connecting';
let lastError: string | null = null;
let initialized = false;

/** Load any saved settings and make them active. Idempotent. */
export async function initUpsConnection(): Promise<void> {
  if (initialized) return;
  initialized = true;
  activeSettings = await loadConnectionSettings();
  activeConfig = resolveNutConfig(activeSettings);
  connectionState = 'connecting';
  lastError = null;
}

/** The NUT config all UPS traffic should use right now. */
export function getActiveNutConfig(): NutConfig {
  return activeConfig;
}

/** The settings behind the active config (saved, or env defaults). */
export function getActiveConnectionSettings(): UpsConnectionSettings {
  return activeSettings;
}

export function noteUpsConnectionSuccess(): void {
  connectionState = 'connected';
  lastError = null;
}

export function noteUpsConnectionFailure(error: unknown): void {
  connectionState = 'disconnected';
  lastError = error instanceof Error ? error.message : 'Unknown connection error.';
}

/** Human-readable description of where the dashboard is pointing. Pure. */
export function describeEndpoint(settings: UpsConnectionSettings, config: NutConfig = resolveNutConfig(settings)): string {
  const where = settings.mode === 'local' ? 'this server' : 'network';
  return `${config.ups} @ ${config.host}:${config.port} (${where})`;
}

/** The API view of the connection. The password is never included. */
export function getConnectionView(): UpsConnection {
  return {
    mode: activeSettings.mode,
    host: activeConfig.host,
    port: activeConfig.port,
    upsName: activeConfig.ups,
    username: activeConfig.username,
    passwordSet: Boolean(activeConfig.password),
    state: connectionState,
    activeEndpoint: describeEndpoint(activeSettings, activeConfig),
    lastError,
  };
}

/**
 * Validate, persist and apply a connection update. The poll loop picks the
 * new config up on its next tick (the routes also trigger an immediate
 * poll), so the state settles to connected/disconnected within a cycle.
 */
export async function saveAndApplyConnection(update: UpsConnectionUpdate): Promise<UpsConnection> {
  await initUpsConnection();
  const settings = validateConnectionUpdate(update, activeSettings);
  await saveConnectionSettings(settings);
  activeSettings = settings;
  activeConfig = resolveNutConfig(settings);
  connectionState = 'connecting';
  lastError = null;
  return getConnectionView();
}
