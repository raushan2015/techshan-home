import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerWidgetRoutes } from '../src/modules/widgets/routes';
import {
  DEFAULT_NEWS_FEED_URL,
  DEFAULT_WORLD_CLOCK_ZONES,
  localDateString,
} from '../src/modules/widgets/planner-store';

/**
 * Route-level flow over the real handlers (inject, no HTTP): planner
 * reads start from defaults, writes round-trip, invalid payloads are
 * rejected. Cleans up after itself — the store points at the app data
 * directory, so the suite restores the pristine defaults at the end.
 */
let app: FastifyInstance;
const today = localDateString();

async function resetPlanner() {
  await app.inject({
    method: 'PUT',
    url: '/api/v1/widgets/planner/checklist',
    payload: { today, items: [] },
  });
  await app.inject({ method: 'PUT', url: '/api/v1/widgets/planner/note', payload: { text: '' } });
  await app.inject({
    method: 'PUT',
    url: '/api/v1/widgets/planner/prefs',
    payload: { newsFeedUrl: DEFAULT_NEWS_FEED_URL, worldClockZones: DEFAULT_WORLD_CLOCK_ZONES },
  });
}

beforeAll(async () => {
  app = Fastify();
  await registerWidgetRoutes(app);
  await app.ready();
  await resetPlanner();
});

afterAll(async () => {
  await resetPlanner();
  await app.close();
});

describe('widget planner routes', () => {
  it('serves defaults for a fresh planner', async () => {
    const response = await app.inject({ method: 'GET', url: `/api/v1/widgets/planner?today=${today}` });
    expect(response.statusCode).toBe(200);
    const state = response.json();
    expect(state.checklist).toEqual({ date: today, items: [] });
    expect(state.note).toEqual({ text: '', updatedAt: expect.any(String) });
    expect(state.prefs.newsFeedUrl).toBe(DEFAULT_NEWS_FEED_URL);
    expect(state.prefs.worldClockZones).toEqual(DEFAULT_WORLD_CLOCK_ZONES);
  });

  it('round-trips checklist items and applies them to later reads', async () => {
    const item = { id: 'test-1', text: 'Route test task', done: true, createdAt: new Date().toISOString() };
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/v1/widgets/planner/checklist',
      payload: { today, items: [item] },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().checklist.items).toEqual([item]);

    const read = await app.inject({ method: 'GET', url: `/api/v1/widgets/planner?today=${today}` });
    expect(read.json().checklist.items).toEqual([item]);

    // Reading with a different day clears the check (daily reset).
    const tomorrow = localDateString(new Date(Date.now() + 24 * 60 * 60 * 1000));
    const nextDay = await app.inject({ method: 'GET', url: `/api/v1/widgets/planner?today=${tomorrow}` });
    expect(nextDay.json().checklist.items[0].done).toBe(false);
  });

  it('round-trips the sticky note with an edited timestamp', async () => {
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/v1/widgets/planner/note',
      payload: { text: 'Route test note' },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().note.text).toBe('Route test note');
    expect(saved.json().note.updatedAt).toBeTruthy();
  });

  it('round-trips preferences and rejects invalid ones', async () => {
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/v1/widgets/planner/prefs',
      payload: { newsFeedUrl: 'https://example.com/rss.xml', worldClockZones: ['Europe/London', 'UTC'] },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().prefs).toEqual({ newsFeedUrl: 'https://example.com/rss.xml', worldClockZones: ['Europe/London', 'UTC'] });

    const bad = await app.inject({
      method: 'PUT',
      url: '/api/v1/widgets/planner/prefs',
      payload: { newsFeedUrl: 'not a url', worldClockZones: [] },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('rejects malformed checklist payloads with 400', async () => {
    const bad = await app.inject({
      method: 'PUT',
      url: '/api/v1/widgets/planner/checklist',
      payload: { today: '29/11/2026', items: [] },
    });
    expect(bad.statusCode).toBe(400);
    const badItem = await app.inject({
      method: 'PUT',
      url: '/api/v1/widgets/planner/checklist',
      payload: { today, items: [{ id: 'x', text: '', done: false, createdAt: 'now' }] },
    });
    expect(badItem.statusCode).toBe(400);
  });
});
