import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_NOTIFICATIONS,
  NotificationStore,
  buildNotification,
  capNotifications,
  countUnread,
} from '../src/modules/notifications/store';

let directory: string;
let store: NotificationStore;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'notifications-test-'));
  store = new NotificationStore(directory);
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('buildNotification', () => {
  it('trims the title and normalizes an empty body to null', () => {
    const item = buildNotification({ source: 'webhook', level: 'info', title: '  Backup done  ', body: '  ' }, new Date('2026-01-01T00:00:00.000Z'));
    expect(item).toMatchObject({ title: 'Backup done', body: null, read: false, source: 'webhook', level: 'info' });
    expect(item.time).toBe('2026-01-01T00:00:00.000Z');
  });

  it('keeps a real body, trimmed', () => {
    const item = buildNotification({ source: 'ups', level: 'alert', title: 'Mains lost', body: '  running on battery ' });
    expect(item.body).toBe('running on battery');
  });
});

describe('capNotifications / countUnread', () => {
  it('caps to the newest items', () => {
    const items = Array.from({ length: 10 }, (_, i) => buildNotification({ source: 't', level: 'info', title: `n${i}` }));
    expect(capNotifications(items, 3)).toHaveLength(3);
    expect(capNotifications(items, 3)[0].title).toBe('n0');
  });

  it('counts only unread items', () => {
    const items = [
      { ...buildNotification({ source: 't', level: 'info', title: 'a' }), read: true },
      buildNotification({ source: 't', level: 'info', title: 'b' }),
      buildNotification({ source: 't', level: 'alert', title: 'c' }),
    ];
    expect(countUnread(items)).toBe(2);
  });
});

describe('NotificationStore', () => {
  it('adds newest first and persists across instances', async () => {
    await store.add({ source: 'webhook', level: 'info', title: 'First' });
    await store.add({ source: 'ups', level: 'alert', title: 'Second' });
    const list = await store.list();
    expect(list.map((item) => item.title)).toEqual(['Second', 'First']);
    expect(list[0]).toMatchObject({ source: 'ups', level: 'alert', read: false });

    const reopened = new NotificationStore(directory);
    expect((await reopened.list()).map((item) => item.title)).toEqual(['Second', 'First']);
  });

  it('caps the stored list at MAX_NOTIFICATIONS', async () => {
    for (let i = 0; i < MAX_NOTIFICATIONS + 5; i += 1) {
      await store.add({ source: 't', level: 'info', title: `n${i}` });
    }
    const list = await store.list();
    expect(list).toHaveLength(MAX_NOTIFICATIONS);
    expect(list[0].title).toBe(`n${MAX_NOTIFICATIONS + 4}`);
    expect(list[list.length - 1].title).toBe('n5');
  });

  it('tracks read flags per item and for all items', async () => {
    const a = await store.add({ source: 't', level: 'info', title: 'A' });
    await store.add({ source: 't', level: 'info', title: 'B' });
    expect(countUnread(await store.list())).toBe(2);

    expect(await store.markRead(a.id)).toBe(true);
    expect(countUnread(await store.list())).toBe(1);
    expect((await store.list()).find((item) => item.id === a.id)?.read).toBe(true);

    expect(await store.markRead('no-such-id')).toBe(false);

    await store.markAllRead();
    expect(countUnread(await store.list())).toBe(0);
  });

  it('clears the inbox', async () => {
    await store.add({ source: 't', level: 'info', title: 'A' });
    await store.clear();
    expect(await store.list()).toEqual([]);
    expect(await new NotificationStore(directory).list()).toEqual([]);
  });
});
