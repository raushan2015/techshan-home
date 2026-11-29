import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerLayoutRoutes } from '../src/modules/layout/routes';
import { defaultLayout } from '../src/modules/layout/store';

/**
 * Route-level flow over the real handlers (inject, no HTTP). The
 * store points at the app data directory, so the suite restores the
 * pristine starter layout at the end — the same discipline as the
 * widget planner route tests.
 */
let app: FastifyInstance;

async function restoreDefault() {
  await app.inject({ method: 'PUT', url: '/api/v1/layout', payload: defaultLayout() });
}

beforeAll(async () => {
  app = Fastify();
  await registerLayoutRoutes(app);
  await app.ready();
  await restoreDefault();
});

afterAll(async () => {
  await restoreDefault();
  await app.close();
});

describe('layout routes', () => {
  it('serves the current layout', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/layout' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(defaultLayout());
  });

  it('round-trips a saved two-page layout', async () => {
    const doc = {
      pages: [
        { id: 'alpha', name: 'Alpha', items: [{ instanceId: 'i1', widgetId: 'pomodoro', span: 6 }] },
        { id: 'beta', name: 'Beta', items: [{ instanceId: 'i2', widgetId: 'rates', span: 4 }] },
      ],
    };
    const saved = await app.inject({ method: 'PUT', url: '/api/v1/layout', payload: doc });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual(doc);

    const fetched = await app.inject({ method: 'GET', url: '/api/v1/layout' });
    expect(fetched.json()).toEqual(doc);
  });

  it('drops unknown widgets and clamps spans instead of failing', async () => {
    const doc = {
      pages: [{
        id: 'alpha',
        name: 'Alpha',
        items: [
          { instanceId: 'i1', widgetId: 'ghost-widget', span: 6 },
          { instanceId: 'i2', widgetId: 'news', span: 5 },
        ],
      }],
    };
    const saved = await app.inject({ method: 'PUT', url: '/api/v1/layout', payload: doc });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().pages[0].items).toEqual([{ instanceId: 'i2', widgetId: 'news', span: 4 }]);
  });

  it('rejects structurally invalid documents with 400', async () => {
    const tooManyPages = {
      pages: Array.from({ length: 11 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, items: [] })),
    };
    const response = await app.inject({ method: 'PUT', url: '/api/v1/layout', payload: tooManyPages });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toContain('at most 10 pages');

    const empty = await app.inject({ method: 'PUT', url: '/api/v1/layout', payload: { pages: [] } });
    expect(empty.statusCode).toBe(400);

    const garbage = await app.inject({ method: 'PUT', url: '/api/v1/layout', payload: { nope: true } });
    expect(garbage.statusCode).toBe(400);
  });
});
