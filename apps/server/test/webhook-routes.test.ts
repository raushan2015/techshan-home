import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerNotificationRoutes } from '../src/modules/notifications/routes';
import { registerWebhookRoutes } from '../src/modules/webhooks/routes';

/**
 * Route-level flow over the real handlers (inject, no HTTP): the hook
 * endpoints are open while no token is set, demand the token once one
 * is set, and reopen when it is cleared. Cleans up after itself —
 * the stores point at the app data directory.
 */
let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  await registerNotificationRoutes(app);
  await registerWebhookRoutes(app);
  await app.ready();
  // Known starting point: no token, empty inbox.
  await app.inject({ method: 'PUT', url: '/api/v1/webhooks/settings', payload: { token: null } });
  await app.inject({ method: 'DELETE', url: '/api/v1/notifications' });
});

afterAll(async () => {
  await app.inject({ method: 'PUT', url: '/api/v1/webhooks/settings', payload: { token: null } });
  await app.inject({ method: 'DELETE', url: '/api/v1/notifications' });
  await app.close();
});

describe('webhook routes', () => {
  it('creates a notification while open, and the inbox shows it unread', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/hooks/notify',
      payload: { title: 'Backup finished', body: 'Nightly backup completed.', level: 'info' },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ source: 'webhook', title: 'Backup finished', read: false });

    const inbox = await app.inject({ method: 'GET', url: '/api/v1/notifications' });
    expect(inbox.statusCode).toBe(200);
    expect(inbox.json().unreadCount).toBe(1);
    expect(inbox.json().notifications[0].title).toBe('Backup finished');
  });

  it('rejects invalid notify payloads with 400', async () => {
    const bad = await app.inject({ method: 'POST', url: '/api/v1/hooks/notify', payload: { title: '   ' } });
    expect(bad.statusCode).toBe(400);
    const badLevel = await app.inject({ method: 'POST', url: '/api/v1/hooks/notify', payload: { title: 'x', level: 'urgent' } });
    expect(badLevel.statusCode).toBe(400);
  });

  it('stores pushed values and lists them back', async () => {
    const pushed = await app.inject({
      method: 'POST',
      url: '/api/v1/hooks/value',
      payload: { key: 'test.metric', value: 42, unit: 'ms' },
    });
    expect(pushed.statusCode).toBe(200);
    expect(pushed.json()).toMatchObject({ key: 'test.metric', value: 42, unit: 'ms' });

    const values = await app.inject({ method: 'GET', url: '/api/v1/hooks/values' });
    expect(values.json().values.some((value: { key: string }) => value.key === 'test.metric')).toBe(true);
  });

  it('enforces the token once set, via header or query, until cleared', async () => {
    const settings = await app.inject({ method: 'GET', url: '/api/v1/webhooks/settings' });
    expect(settings.json()).toEqual({ tokenSet: false });

    const set = await app.inject({ method: 'PUT', url: '/api/v1/webhooks/settings', payload: { token: 'route-test-token' } });
    expect(set.json()).toEqual({ tokenSet: true });

    const noToken = await app.inject({ method: 'POST', url: '/api/v1/hooks/notify', payload: { title: 'Nope' } });
    expect(noToken.statusCode).toBe(401);

    const wrongToken = await app.inject({
      method: 'POST', url: '/api/v1/hooks/notify',
      headers: { 'x-webhook-token': 'wrong' }, payload: { title: 'Nope' },
    });
    expect(wrongToken.statusCode).toBe(401);

    const headerToken = await app.inject({
      method: 'POST', url: '/api/v1/hooks/notify',
      headers: { 'x-webhook-token': 'route-test-token' }, payload: { title: 'With header' },
    });
    expect(headerToken.statusCode).toBe(201);

    const queryToken = await app.inject({
      method: 'POST', url: '/api/v1/hooks/notify?token=route-test-token', payload: { title: 'With query' },
    });
    expect(queryToken.statusCode).toBe(201);

    const cleared = await app.inject({ method: 'PUT', url: '/api/v1/webhooks/settings', payload: { token: null } });
    expect(cleared.json()).toEqual({ tokenSet: false });
    const openAgain = await app.inject({ method: 'POST', url: '/api/v1/hooks/notify', payload: { title: 'Open again' } });
    expect(openAgain.statusCode).toBe(201);
  });

  it('marks notifications read individually and in bulk', async () => {
    const inbox = await app.inject({ method: 'GET', url: '/api/v1/notifications' });
    const first = inbox.json().notifications[0];
    const marked = await app.inject({ method: 'POST', url: `/api/v1/notifications/${first.id}/read` });
    expect(marked.statusCode).toBe(200);
    expect(marked.json().notifications.find((item: { id: string }) => item.id === first.id).read).toBe(true);

    const missing = await app.inject({ method: 'POST', url: '/api/v1/notifications/nope/read' });
    expect(missing.statusCode).toBe(404);

    const all = await app.inject({ method: 'POST', url: '/api/v1/notifications/read-all' });
    expect(all.json().unreadCount).toBe(0);
  });
});
