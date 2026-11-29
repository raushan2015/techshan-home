/**
 * Typed fetch client for the Wake-on-LAN API (`/api/v1/wol/*`).
 * Types come from the shared contracts package.
 */
import type { WolDevice, WolDevices, WolWakeResult } from '@techshan/contracts/dashboard';

export type { WolDevice, WolDevices, WolWakeResult };

async function wolRequest<T extends object>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
  });
  const result = (await response.json()) as T | { error?: string };
  if (!response.ok) {
    throw new Error('error' in result ? result.error || 'Wake-on-LAN request failed.' : 'Wake-on-LAN request failed.');
  }
  return result as T;
}

export function loadWolDevices(): Promise<WolDevices> {
  return wolRequest<WolDevices>('/api/v1/wol/devices');
}

export function addWolDevice(input: { name: string; mac: string; broadcast?: string }): Promise<WolDevices> {
  return wolRequest<WolDevices>('/api/v1/wol/devices', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function removeWolDevice(id: string): Promise<WolDevices> {
  return wolRequest<WolDevices>(`/api/v1/wol/devices/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function wakeWolDevice(id: string): Promise<WolWakeResult> {
  return wolRequest<WolWakeResult>(`/api/v1/wol/devices/${encodeURIComponent(id)}/wake`, { method: 'POST' });
}
