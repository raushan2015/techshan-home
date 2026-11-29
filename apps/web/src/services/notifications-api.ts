/**
 * Typed fetch client for the notifications inbox (`/api/v1/notifications`)
 * and the webhook endpoints (`/api/v1/hooks/*`, `/api/v1/webhooks/settings`).
 * Types come from the shared contracts package.
 */
import type {
  DashboardNotification,
  NotificationsResponse,
  PushedValuesResponse,
  WebhookSettings,
} from '@techshan/contracts/dashboard';

export type { DashboardNotification, NotificationsResponse, PushedValuesResponse, WebhookSettings };

async function notificationsRequest<T extends object>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
  });
  const result = (await response.json()) as T | { error?: string };
  if (!response.ok) {
    throw new Error('error' in result ? result.error || 'Notifications request failed.' : 'Notifications request failed.');
  }
  return result as T;
}

export function loadNotifications(): Promise<NotificationsResponse> {
  return notificationsRequest<NotificationsResponse>('/api/v1/notifications');
}

export function markNotificationRead(id: string): Promise<NotificationsResponse> {
  return notificationsRequest<NotificationsResponse>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
}

export function markAllNotificationsRead(): Promise<NotificationsResponse> {
  return notificationsRequest<NotificationsResponse>('/api/v1/notifications/read-all', { method: 'POST' });
}

export function clearNotifications(): Promise<NotificationsResponse> {
  return notificationsRequest<NotificationsResponse>('/api/v1/notifications', { method: 'DELETE' });
}

export function loadPushedValues(): Promise<PushedValuesResponse> {
  return notificationsRequest<PushedValuesResponse>('/api/v1/hooks/values');
}

export function loadWebhookSettings(): Promise<WebhookSettings> {
  return notificationsRequest<WebhookSettings>('/api/v1/webhooks/settings');
}

/** Set a new webhook token, or clear it with null. The token is never read back. */
export function saveWebhookToken(token: string | null): Promise<WebhookSettings> {
  return notificationsRequest<WebhookSettings>('/api/v1/webhooks/settings', {
    method: 'PUT',
    body: JSON.stringify({ token }),
  });
}
