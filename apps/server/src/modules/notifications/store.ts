/**
 * File persistence for dashboard notifications: one small JSON document
 * in the app `data/` directory (same pattern as the UPS module), newest
 * first, capped so the inbox cannot grow without bound.
 *
 * File: notifications.json — { notifications: DashboardNotification[] }
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  dashboardNotificationSchema,
  type DashboardNotification,
  type NotificationLevel,
} from '@techshan/contracts/dashboard';

export const MAX_NOTIFICATIONS = 200;

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');

export type NewNotification = {
  source: string;
  level: NotificationLevel;
  title: string;
  body?: string | null;
};

const notificationsDocSchema = z.object({
  notifications: z.array(dashboardNotificationSchema),
});

/** Keep only the newest `max` items (the list is newest-first). Pure. */
export function capNotifications(
  list: DashboardNotification[],
  max: number = MAX_NOTIFICATIONS,
): DashboardNotification[] {
  return list.slice(0, Math.max(0, max));
}

/** Count the unread items in a list. Pure. */
export function countUnread(list: DashboardNotification[]): number {
  return list.reduce((sum, item) => sum + (item.read ? 0 : 1), 0);
}

let notificationCounter = 0;

/** Build a notification record from validated input. Pure. */
export function buildNotification(input: NewNotification, at: Date = new Date()): DashboardNotification {
  const body = input.body?.trim();
  return {
    id: `${at.getTime()}-${(notificationCounter += 1)}`,
    time: at.toISOString(),
    source: input.source,
    level: input.level,
    title: input.title.trim(),
    body: body ? body : null,
    read: false,
  };
}

export class NotificationStore {
  private readonly file: string;
  private readonly directory: string;
  private cache: DashboardNotification[] | undefined;

  constructor(directory: string = dataDirectory) {
    this.directory = directory;
    this.file = path.join(directory, 'notifications.json');
  }

  async list(): Promise<DashboardNotification[]> {
    return [...(await this.load())];
  }

  async add(input: NewNotification, at: Date = new Date()): Promise<DashboardNotification> {
    const item = buildNotification(input, at);
    const next = capNotifications([item, ...(await this.load())]);
    await this.save(next);
    return item;
  }

  /** Mark one notification read; returns false when the id is unknown. */
  async markRead(id: string): Promise<boolean> {
    const list = await this.load();
    const item = list.find((entry) => entry.id === id);
    if (!item) return false;
    if (!item.read) {
      item.read = true;
      await this.save(list);
    }
    return true;
  }

  async markAllRead(): Promise<void> {
    const list = await this.load();
    if (list.every((item) => item.read)) return;
    for (const item of list) item.read = true;
    await this.save(list);
  }

  async clear(): Promise<void> {
    await this.save([]);
  }

  private async load(): Promise<DashboardNotification[]> {
    if (this.cache) return this.cache;
    try {
      const parsed = notificationsDocSchema.parse(JSON.parse(await readFile(this.file, 'utf8')));
      this.cache = capNotifications(parsed.notifications);
    } catch {
      this.cache = [];
    }
    return this.cache;
  }

  private async save(list: DashboardNotification[]): Promise<void> {
    this.cache = capNotifications(list);
    await mkdir(this.directory, { recursive: true });
    const temporaryFile = `${this.file}.${process.pid}.tmp`;
    await writeFile(temporaryFile, JSON.stringify({ notifications: this.cache }, null, 2), 'utf8');
    await rename(temporaryFile, this.file);
  }
}
