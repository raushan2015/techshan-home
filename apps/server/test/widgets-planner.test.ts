import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PlannerStore,
  buildChecklistItem,
  defaultPlannerState,
  localDateString,
  resetChecklistForDay,
  DEFAULT_NEWS_FEED_URL,
  DEFAULT_WORLD_CLOCK_ZONES,
} from '../src/modules/widgets/planner-store';

describe('planner pure helpers', () => {
  it('formats local day strings with zero padding', () => {
    expect(localDateString(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDateString(new Date(2026, 10, 29, 0, 1))).toBe('2026-11-29');
  });

  it('defaults carry the BBC feed and Tokyo/Kathmandu clocks', () => {
    const state = defaultPlannerState('2026-11-29');
    expect(state.checklist).toEqual({ date: '2026-11-29', items: [] });
    expect(state.note).toEqual({ text: '', updatedAt: null });
    expect(state.prefs.newsFeedUrl).toBe(DEFAULT_NEWS_FEED_URL);
    expect(state.prefs.worldClockZones).toEqual(DEFAULT_WORLD_CLOCK_ZONES);
  });

  it('resets checks on a new day but keeps items and other sections', () => {
    const state = defaultPlannerState('2026-11-28');
    state.checklist.items = [
      { id: 'a', text: 'Water the plants', done: true, createdAt: '2026-11-28T01:00:00.000Z' },
      { id: 'b', text: 'Call home', done: false, createdAt: '2026-11-28T02:00:00.000Z' },
    ];
    state.note = { text: 'keep me', updatedAt: '2026-11-28T03:00:00.000Z' };

    const next = resetChecklistForDay(state, '2026-11-29');
    expect(next).not.toBe(state);
    expect(next.checklist.date).toBe('2026-11-29');
    expect(next.checklist.items.map((item) => item.done)).toEqual([false, false]);
    expect(next.checklist.items.map((item) => item.text)).toEqual(['Water the plants', 'Call home']);
    expect(next.note.text).toBe('keep me');
  });

  it('returns the same reference within the same day', () => {
    const state = defaultPlannerState('2026-11-29');
    expect(resetChecklistForDay(state, '2026-11-29')).toBe(state);
  });

  it('builds trimmed, undone checklist items', () => {
    const at = new Date('2026-11-29T10:00:00.000Z');
    const item = buildChecklistItem('  Buy milk  ', at);
    expect(item.text).toBe('Buy milk');
    expect(item.done).toBe(false);
    expect(item.createdAt).toBe('2026-11-29T10:00:00.000Z');
    expect(item.id.startsWith(`${at.getTime()}-`)).toBe(true);
  });
});

describe('PlannerStore persistence', () => {
  let directory: string;
  let store: PlannerStore;

  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'widgets-planner-'));
    store = new PlannerStore(directory);
  });

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('starts from defaults and persists note, prefs and checklist', async () => {
    const initial = await store.get('2026-11-29');
    expect(initial.checklist.items).toEqual([]);
    expect(initial.note.text).toBe('');

    await store.setNote('Remember the milk', new Date('2026-11-29T10:30:00.000Z'));
    await store.setPrefs({ newsFeedUrl: 'https://example.com/feed.xml', worldClockZones: ['Europe/London'] });
    const item = buildChecklistItem('First task', new Date('2026-11-29T09:00:00.000Z'));
    await store.setChecklist([{ ...item, done: true }], '2026-11-29');

    // A fresh store over the same directory sees the saved document.
    const reloaded = new PlannerStore(directory);
    const state = await reloaded.get('2026-11-29');
    expect(state.note).toEqual({ text: 'Remember the milk', updatedAt: '2026-11-29T10:30:00.000Z' });
    expect(state.prefs).toEqual({ newsFeedUrl: 'https://example.com/feed.xml', worldClockZones: ['Europe/London'] });
    expect(state.checklist.items).toHaveLength(1);
    expect(state.checklist.items[0]?.done).toBe(true);
  });

  it('applies the day reset when reading with a later day', async () => {
    const nextDay = await store.get('2026-11-30');
    expect(nextDay.checklist.date).toBe('2026-11-30');
    expect(nextDay.checklist.items).toHaveLength(1);
    expect(nextDay.checklist.items[0]?.done).toBe(false);
    // The reset is persisted, not just computed.
    const reloaded = new PlannerStore(directory);
    const state = await reloaded.get('2026-11-30');
    expect(state.checklist.date).toBe('2026-11-30');
  });
});
