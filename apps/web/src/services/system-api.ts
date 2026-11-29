/**
 * Typed fetch client for the server-monitoring API (`/api/v1/system/*`).
 * Types come from the shared contracts package.
 */
import type {
  SystemDockerAction,
  SystemDockerResponse,
  SystemStatsResponse,
} from '@techshan/contracts/dashboard';

export type { SystemDockerAction, SystemDockerResponse, SystemStatsResponse };

async function systemRequest<T extends object>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
  });
  const result = (await response.json()) as T | { error?: string };
  if (!response.ok) {
    throw new Error('error' in result ? result.error || 'System request failed.' : 'System request failed.');
  }
  return result as T;
}

export function loadSystemStats(): Promise<SystemStatsResponse> {
  return systemRequest<SystemStatsResponse>('/api/v1/system/stats');
}

export function loadDockerContainers(): Promise<SystemDockerResponse> {
  return systemRequest<SystemDockerResponse>('/api/v1/system/docker');
}

export function runDockerAction(id: string, action: SystemDockerAction['action']): Promise<SystemDockerResponse> {
  return systemRequest<SystemDockerResponse>(`/api/v1/system/docker/${encodeURIComponent(id)}/action`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}
