/**
 * Polling store for the notification inbox. Refreshes every 15 seconds
 * while started (the Dashboard starts it for the bell badge); the inbox
 * panel reads `items`/`unreadCount` and the automation rules subscribe
 * to newly arriving alert-level notifications via `onNewAlert`.
 */
import type { DashboardNotification, NotificationsResponse } from '@techshan/contracts/dashboard';
import {
  clearNotifications,
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notifications-api';

const REFRESH_INTERVAL_MS = 15_000;

type NewAlertListener = (item: DashboardNotification) => void;

class NotificationsStore {
  items = $state<DashboardNotification[]>([]);
  unreadCount = $state(0);
  inboxOpen = $state(false);
  error = $state<string | null>(null);

  #timer: number | undefined;
  #started = false;
  #loaded = false;
  #alertListeners = new Set<NewAlertListener>();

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

  /**
   * Subscribe to unread alert-level notifications that arrive after the
   * initial load (existing alerts do not re-fire). Returns unsubscribe.
   */
  onNewAlert(listener: NewAlertListener): () => void {
    this.#alertListeners.add(listener);
    return () => this.#alertListeners.delete(listener);
  }

  async refresh(): Promise<void> {
    try {
      const next = await loadNotifications();
      const freshAlerts = this.#loaded
        ? next.notifications.filter(
            (item) => !item.read && item.level === 'alert' && !this.items.some((known) => known.id === item.id),
          )
        : [];
      this.#apply(next);
      this.#loaded = true;
      for (const item of freshAlerts) {
        for (const listener of this.#alertListeners) listener(item);
      }
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not load notifications.';
    }
  }

  openInbox(): void {
    this.inboxOpen = true;
    void this.refresh();
  }

  closeInbox(): void {
    this.inboxOpen = false;
  }

  async markRead(id: string): Promise<void> {
    try {
      this.#apply(await markNotificationRead(id));
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not update the notification.';
    }
  }

  async markAllRead(): Promise<void> {
    try {
      this.#apply(await markAllNotificationsRead());
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not update notifications.';
    }
  }

  async clear(): Promise<void> {
    try {
      this.#apply(await clearNotifications());
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not clear notifications.';
    }
  }

  #apply(next: NotificationsResponse): void {
    this.items = next.notifications;
    this.unreadCount = next.unreadCount;
    this.error = null;
  }
}

export const notificationsStore = new NotificationsStore();
