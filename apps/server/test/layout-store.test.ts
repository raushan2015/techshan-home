import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LayoutStore, defaultLayout } from '../src/modules/layout/store';

/**
 * Store behaviour against a throwaway directory: the starter layout
 * is served without being persisted, saves round-trip through disk,
 * and a fresh store over the same directory reads what was saved.
 */
let directory: string;

beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'layout-store-'));
});

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('LayoutStore', () => {
  it('serves the starter layout without writing a file', async () => {
    const store = new LayoutStore(directory);
    const layout = await store.get();
    expect(layout).toEqual(defaultLayout());
    expect(layout.pages).toHaveLength(1);
    expect(layout.pages[0].name).toBe('My Panel');
    expect(layout.pages[0].items.map((item) => item.widgetId)).toEqual([
      'rates', 'checklist', 'world-clocks', 'news', 'ups-mini',
    ]);
    await expect(readFile(path.join(directory, 'panels-layout.json'), 'utf8')).rejects.toThrow();
  });

  it('persists a saved layout and reads it back in a new store', async () => {
    const store = new LayoutStore(directory);
    const custom = {
      pages: [
        { id: 'one', name: 'One', items: [{ instanceId: 'x', widgetId: 'news', span: 12 as const }] },
        { id: 'two', name: 'Two', items: [] },
      ],
    };
    await store.set(custom);
    expect(await store.get()).toEqual(custom);

    const reopened = new LayoutStore(directory);
    expect(await reopened.get()).toEqual(custom);
    const onDisk: unknown = JSON.parse(await readFile(path.join(directory, 'panels-layout.json'), 'utf8'));
    expect(onDisk).toEqual(custom);
  });

  it('falls back to the starter layout when the file is damaged', async () => {
    const brokenDirectory = await mkdtemp(path.join(tmpdir(), 'layout-store-broken-'));
    try {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(path.join(brokenDirectory, 'panels-layout.json'), '{not json', 'utf8');
      const store = new LayoutStore(brokenDirectory);
      expect(await store.get()).toEqual(defaultLayout());
    } finally {
      await rm(brokenDirectory, { recursive: true, force: true });
    }
  });
});
