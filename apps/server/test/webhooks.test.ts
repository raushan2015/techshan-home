import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  webhookNotifyRequestSchema,
  webhookTokenUpdateSchema,
  webhookValueRequestSchema,
} from '@techshan/contracts/dashboard';
import {
  WebhookTokenStore,
  extractWebhookToken,
  hashWebhookToken,
  webhookTokenMatches,
} from '../src/modules/webhooks/token';
import {
  MAX_PUSHED_KEYS,
  PushedValuesStore,
  upsertPushedValue,
  type PushedValue,
} from '../src/modules/webhooks/values-store';

describe('webhook payload validation', () => {
  it('accepts a minimal and a full notify payload', () => {
    expect(webhookNotifyRequestSchema.safeParse({ title: 'Backup finished' }).success).toBe(true);
    expect(webhookNotifyRequestSchema.safeParse({ title: 'Disk almost full', body: '/ is at 91%', level: 'alert' }).success).toBe(true);
  });

  it('rejects bad notify payloads', () => {
    expect(webhookNotifyRequestSchema.safeParse({}).success).toBe(false);
    expect(webhookNotifyRequestSchema.safeParse({ title: '' }).success).toBe(false);
    expect(webhookNotifyRequestSchema.safeParse({ title: 'x'.repeat(201) }).success).toBe(false);
    expect(webhookNotifyRequestSchema.safeParse({ title: 'ok', body: 'x'.repeat(2001) }).success).toBe(false);
    expect(webhookNotifyRequestSchema.safeParse({ title: 'ok', level: 'urgent' }).success).toBe(false);
  });

  it('accepts string and number values, rejects bad value payloads', () => {
    expect(webhookValueRequestSchema.safeParse({ key: 'pool.temp', value: 21.5 }).success).toBe(true);
    expect(webhookValueRequestSchema.safeParse({ key: 'door', value: 'open', label: 'Front door', unit: '' }).success).toBe(true);
    expect(webhookValueRequestSchema.safeParse({ value: 1 }).success).toBe(false);
    expect(webhookValueRequestSchema.safeParse({ key: 'k'.repeat(65), value: 1 }).success).toBe(false);
    expect(webhookValueRequestSchema.safeParse({ key: 'k', value: 'x'.repeat(501) }).success).toBe(false);
    expect(webhookValueRequestSchema.safeParse({ key: 'k', value: true }).success).toBe(false);
    expect(webhookValueRequestSchema.safeParse({ key: 'k', value: 1, unit: 'x'.repeat(17) }).success).toBe(false);
  });

  it('validates token updates', () => {
    expect(webhookTokenUpdateSchema.safeParse({ token: 'a'.repeat(8) }).success).toBe(true);
    expect(webhookTokenUpdateSchema.safeParse({ token: null }).success).toBe(true);
    expect(webhookTokenUpdateSchema.safeParse({ token: 'short' }).success).toBe(false);
    expect(webhookTokenUpdateSchema.safeParse({}).success).toBe(false);
  });
});

describe('webhook token matching', () => {
  const stored = hashWebhookToken('s3cret-token');

  it('is open while no token is set', () => {
    expect(webhookTokenMatches(null, null)).toBe(true);
    expect(webhookTokenMatches('anything', null)).toBe(true);
  });

  it('requires the exact token once set', () => {
    expect(webhookTokenMatches('s3cret-token', stored)).toBe(true);
    expect(webhookTokenMatches('wrong-token', stored)).toBe(false);
    expect(webhookTokenMatches(null, stored)).toBe(false);
    expect(webhookTokenMatches('', stored)).toBe(false);
  });

  it('hashes deterministically and extracts from header or query', () => {
    expect(hashWebhookToken('s3cret-token')).toBe(stored);
    expect(hashWebhookToken('other-token')).not.toBe(stored);
    expect(extractWebhookToken({ 'x-webhook-token': 'abc' }, {})).toBe('abc');
    expect(extractWebhookToken({}, { token: 'xyz' })).toBe('xyz');
    expect(extractWebhookToken({ 'x-webhook-token': 'abc' }, { token: 'xyz' })).toBe('abc');
    expect(extractWebhookToken({}, {})).toBe(null);
  });
});

describe('WebhookTokenStore', () => {
  let directory: string;
  let tokens: WebhookTokenStore;

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'webhook-token-test-'));
    tokens = new WebhookTokenStore(directory);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('starts unset, persists a set token as a hash, and clears', async () => {
    expect(await tokens.loadHash()).toBe(null);
    await tokens.setToken('s3cret-token');
    expect(await tokens.loadHash()).toBe(hashWebhookToken('s3cret-token'));
    expect(await new WebhookTokenStore(directory).loadHash()).toBe(hashWebhookToken('s3cret-token'));
    await tokens.setToken(null);
    expect(await tokens.loadHash()).toBe(null);
  });
});

describe('pushed values', () => {
  const entry = (key: string, value: string | number, updatedAt: string): PushedValue => ({
    key, label: null, value, unit: null, updatedAt,
  });

  it('upsert replaces the same key and keeps newest first', () => {
    let values: PushedValue[] = [];
    values = upsertPushedValue(values, entry('a', 1, '2026-01-01T00:00:00.000Z'));
    values = upsertPushedValue(values, entry('b', 2, '2026-01-01T00:01:00.000Z'));
    values = upsertPushedValue(values, entry('a', 3, '2026-01-01T00:02:00.000Z'));
    expect(values.map((value) => value.key)).toEqual(['a', 'b']);
    expect(values[0].value).toBe(3);
  });

  it('upsert evicts the least recently updated keys beyond the cap', () => {
    let values: PushedValue[] = [];
    for (let i = 0; i < MAX_PUSHED_KEYS + 5; i += 1) {
      values = upsertPushedValue(values, entry(`k${i}`, i, new Date(i * 1000).toISOString()));
    }
    expect(values).toHaveLength(MAX_PUSHED_KEYS);
    expect(values[0].key).toBe(`k${MAX_PUSHED_KEYS + 4}`);
    expect(values.some((value) => value.key === 'k0')).toBe(false);
  });

  it('store keeps the latest value per key and persists', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'webhook-values-test-'));
    try {
      const values = new PushedValuesStore(directory);
      await values.set({ key: 'pool.temp', value: 20, unit: '°C', label: 'Pool' });
      const updated = await values.set({ key: 'pool.temp', value: 21.5 });
      expect(updated.value).toBe(21.5);
      // label/unit from the earlier push are replaced, not merged
      expect(updated.label).toBe(null);
      const list = await values.list();
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ key: 'pool.temp', value: 21.5 });
      expect((await new PushedValuesStore(directory).list())[0].value).toBe(21.5);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
