/**
 * Typed fetch client for the UPS API (`/api/v1/ups/*`).
 * Types come from the shared contracts package; this file only adds the
 * timer shape (server bookkeeping, not a contract type) and fetch plumbing.
 */
import type {
  UpsAutomation,
  UpsConnection,
  UpsConnectionMode,
  UpsConnectionTestRequest,
  UpsConnectionTestResult,
  UpsConnectionUpdate,
  UpsDetectedUps,
  UpsDetectRequest,
  UpsDetectResponse,
  UpsDeviceSettingUpdate,
  UpsDeviceSettingsResponse,
  UpsEventsResponse,
  UpsHistory,
  UpsHistoryRange,
  UpsSettings,
  UpsStatus,
  UpsTimerKind,
} from '@techshan/contracts/dashboard';

export type {
  UpsAutomation,
  UpsConnection,
  UpsConnectionMode,
  UpsConnectionTestRequest,
  UpsConnectionTestResult,
  UpsConnectionUpdate,
  UpsDetectedUps,
  UpsDetectRequest,
  UpsDetectResponse,
  UpsDeviceSettingUpdate,
  UpsDeviceSettingsResponse,
  UpsEventsResponse,
  UpsHistory,
  UpsHistoryRange,
  UpsSettings,
  UpsStatus,
  UpsTimerKind,
};

export type UpsActiveTimer = {
  kind: UpsTimerKind;
  command: 'shutdown.stayoff' | 'shutdown.return';
  expiresAt: string;
} | null;

export type UpsAutomationState = UpsAutomation & { activeTimer: UpsActiveTimer };

export type UpsCommand =
  | 'beeper.toggle'
  | 'test.battery.start.quick'
  | 'load.on'
  | 'load.off'
  | 'shutdown.return'
  | 'shutdown.stayoff'
  | 'shutdown.stop';

async function upsRequest<T extends object>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
  });
  const result = (await response.json()) as T | { error?: string };
  if (!response.ok) {
    throw new Error('error' in result ? result.error || 'UPS request failed.' : 'UPS request failed.');
  }
  return result as T;
}

export function loadUpsStatus(): Promise<UpsStatus> {
  return upsRequest<UpsStatus>('/api/v1/ups/status');
}

export function loadUpsHistory(range: UpsHistoryRange): Promise<UpsHistory> {
  return upsRequest<UpsHistory>(`/api/v1/ups/history?range=${encodeURIComponent(range)}`);
}

export function loadUpsEvents(): Promise<UpsEventsResponse> {
  return upsRequest<UpsEventsResponse>('/api/v1/ups/events');
}

export function runUpsControl(command: UpsCommand, confirm = false): Promise<{ ok: boolean; command: string }> {
  return upsRequest(`/api/v1/ups/controls/${encodeURIComponent(command)}`, {
    method: 'POST',
    body: JSON.stringify({ confirm }),
  });
}

export function loadUpsDeviceSettings(): Promise<UpsDeviceSettingsResponse> {
  return upsRequest<UpsDeviceSettingsResponse>('/api/v1/ups/device-settings');
}

export function saveUpsDeviceSetting(name: string, value: number): Promise<UpsDeviceSettingUpdate> {
  return upsRequest<UpsDeviceSettingUpdate>('/api/v1/ups/device-settings', {
    method: 'PUT',
    body: JSON.stringify({ name, value }),
  });
}

export function loadUpsSettings(): Promise<UpsSettings> {
  return upsRequest<UpsSettings>('/api/v1/ups/settings');
}

export function saveUpsSettings(settings: UpsSettings): Promise<UpsSettings> {
  return upsRequest<UpsSettings>('/api/v1/ups/settings', { method: 'PUT', body: JSON.stringify(settings) });
}

export function loadUpsAutomation(): Promise<UpsAutomationState> {
  return upsRequest<UpsAutomationState>('/api/v1/ups/automation');
}

export function saveUpsAutomation(automation: UpsAutomation): Promise<UpsAutomationState> {
  return upsRequest<UpsAutomationState>('/api/v1/ups/automation', { method: 'PUT', body: JSON.stringify(automation) });
}

export function startUpsTimer(kind: UpsTimerKind, minutes: number): Promise<UpsAutomationState> {
  return upsRequest<UpsAutomationState>('/api/v1/ups/timers', {
    method: 'POST',
    body: JSON.stringify({ action: 'start', kind, minutes }),
  });
}

export function cancelUpsTimer(): Promise<UpsAutomationState> {
  return upsRequest<UpsAutomationState>('/api/v1/ups/timers', {
    method: 'POST',
    body: JSON.stringify({ action: 'cancel' }),
  });
}

export function loadUpsConnection(): Promise<UpsConnection> {
  return upsRequest<UpsConnection>('/api/v1/ups/connection');
}

export function saveUpsConnection(update: UpsConnectionUpdate): Promise<UpsConnection> {
  return upsRequest<UpsConnection>('/api/v1/ups/connection', { method: 'PUT', body: JSON.stringify(update) });
}

export function testUpsConnection(request: UpsConnectionTestRequest): Promise<UpsConnectionTestResult> {
  return upsRequest<UpsConnectionTestResult>('/api/v1/ups/connection/test', { method: 'POST', body: JSON.stringify(request) });
}

export function detectUpsServers(request: UpsDetectRequest): Promise<UpsDetectResponse> {
  return upsRequest<UpsDetectResponse>('/api/v1/ups/connection/detect', { method: 'POST', body: JSON.stringify(request) });
}
