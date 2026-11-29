import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NotificationStore } from '../src/modules/notifications/store';
import { handleUpsTransition, notificationForUpsTransition } from '../src/modules/notifications/ups-bridge';

describe('notificationForUpsTransition', () => {
  it('maps mains-lost to an alert notification from the UPS', () => {
    expect(notificationForUpsTransition('mains-lost', 'Mains power lost — running on battery.')).toEqual({
      source: 'ups',
      level: 'alert',
      title: 'Mains power lost',
      body: 'Mains power lost — running on battery.',
    });
  });

  it('maps mains-restored to an info notification', () => {
    expect(notificationForUpsTransition('mains-restored', 'Mains power restored after 42s on battery.')).toEqual({
      source: 'ups',
      level: 'info',
      title: 'Mains power restored',
      body: 'Mains power restored after 42s on battery.',
    });
  });

  it('stays quiet for the other transitions', () => {
    expect(notificationForUpsTransition('low-battery', 'Battery is low')).toBe(null);
    expect(notificationForUpsTransition('battery-ok', 'Battery recovered')).toBe(null);
  });
});

describe('handleUpsTransition', () => {
  let directory: string;
  let store: NotificationStore;

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'ups-notifications-test-'));
    store = new NotificationStore(directory);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('writes the mapped notification into the inbox', async () => {
    const created = await handleUpsTransition('mains-lost', 'Mains power lost — running on battery.', store);
    expect(created).toMatchObject({ source: 'ups', level: 'alert', title: 'Mains power lost', read: false });
    const list = await store.list();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(created?.id);
  });

  it('writes nothing for unmapped transitions', async () => {
    expect(await handleUpsTransition('low-battery', 'Battery is low', store)).toBe(null);
    expect(await store.list()).toEqual([]);
  });
});
