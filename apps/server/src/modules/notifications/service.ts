/**
 * Notification service: the shared inbox every producer writes to
 * (webhooks, the UPS bridge, future modules) and the API reads from.
 * Owns the singleton store; tests use their own NotificationStore.
 */
import type { DashboardNotification, NotificationsResponse } from '@techshan/contracts/dashboard';
import { NotificationStore, countUnread, type NewNotification } from './store.js';

export const notificationStore = new NotificationStore();

export async function createNotification(input: NewNotification): Promise<DashboardNotification> {
  return notificationStore.add(input);
}

export async function getNotifications(): Promise<NotificationsResponse> {
  const notifications = await notificationStore.list();
  return { notifications, unreadCount: countUnread(notifications) };
}
