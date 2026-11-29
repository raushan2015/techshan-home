/**
 * Typed fetch client for the camera API (`/api/v1/camera/*`).
 * The settings view is masked by design — the source URL (which
 * carries credentials) never comes back from the server.
 */
import type { CameraSettingsView } from '@techshan/contracts/dashboard';

export type { CameraSettingsView };

async function cameraRequest<T extends object>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
  });
  const result = (await response.json()) as T | { error?: string };
  if (!response.ok) {
    throw new Error('error' in result ? result.error || 'Camera request failed.' : 'Camera request failed.');
  }
  return result as T;
}

export function loadCameraSettings(): Promise<CameraSettingsView> {
  return cameraRequest<CameraSettingsView>('/api/v1/camera/settings');
}

export function saveCameraSettings(input: { name: string; sourceUrl: string }): Promise<CameraSettingsView> {
  return cameraRequest<CameraSettingsView>('/api/v1/camera/settings', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function clearCameraSettings(): Promise<CameraSettingsView> {
  return cameraRequest<CameraSettingsView>('/api/v1/camera/settings', { method: 'DELETE' });
}

/** Frame URL with a cache-busting tick so the browser refetches. */
export function cameraFrameUrl(tick: number): string {
  return `/api/v1/camera/frame?t=${tick}`;
}
