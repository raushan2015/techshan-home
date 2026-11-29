/**
 * Webhook routes.
 *
 * - `POST /api/v1/hooks/notify` — create a notification (source
 *   "webhook") in the shared inbox.
 * - `POST /api/v1/hooks/value` — push the latest value for a key,
 *   shown as a live tile on the Server page.
 * - `GET  /api/v1/hooks/values` — the current pushed values.
 * - `GET/PUT /api/v1/webhooks/settings` — whether a webhook token is
 *   set, and set/clear it. Once a token is set, the two POST hooks
 *   require it (header `x-webhook-token` or `?token=`); while unset
 *   they are open.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  dashboardNotificationSchema,
  pushedValueSchema,
  pushedValuesResponseSchema,
  webhookNotifyRequestSchema,
  webhookSettingsSchema,
  webhookTokenUpdateSchema,
  webhookValueRequestSchema,
} from '@techshan/contracts/dashboard';
import { createNotification } from '../notifications/service.js';
import { extractWebhookToken, webhookTokenMatches, webhookTokenStore } from './token.js';
import { pushedValuesStore } from './values-store.js';

const errorResponse = {
  type: 'object',
  properties: { error: { type: 'string' } },
  required: ['error'],
} as const;

const notificationObject = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    time: { type: 'string' },
    source: { type: 'string' },
    level: { type: 'string', enum: ['info', 'alert'] },
    title: { type: 'string' },
    body: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    read: { type: 'boolean' },
  },
  required: ['id', 'time', 'source', 'level', 'title', 'body', 'read'],
} as const;

const pushedValueObject = {
  type: 'object',
  properties: {
    key: { type: 'string' },
    label: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    value: { anyOf: [{ type: 'string' }, { type: 'number' }] },
    unit: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    updatedAt: { type: 'string' },
  },
  required: ['key', 'label', 'value', 'unit', 'updatedAt'],
} as const;

const webhookSettingsObject = {
  type: 'object',
  properties: { tokenSet: { type: 'boolean' } },
  required: ['tokenSet'],
} as const;

/** Gate a hook request on the webhook token; sends the 401 itself. */
async function requireWebhookToken(request: FastifyRequest, reply: FastifyReply): Promise<boolean> {
  const storedHash = await webhookTokenStore.loadHash();
  if (storedHash === null) return true;
  const provided = extractWebhookToken(request.headers, (request.query ?? {}) as Record<string, unknown>);
  if (webhookTokenMatches(provided, storedHash)) return true;
  await reply.code(401).send({ error: 'A valid webhook token is required (x-webhook-token header or ?token=).' });
  return false;
}

export async function registerWebhookRoutes(server: FastifyInstance) {
  server.post('/api/v1/hooks/notify', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Push a notification',
      description: 'Creates a notification in the shared inbox from any script: curl -X POST /api/v1/hooks/notify -d \'{"title":"Backup finished"}\'. Requires the webhook token once one is set.',
      response: {
        201: { description: 'The created notification.', ...notificationObject },
        400: { description: 'Invalid payload.', ...errorResponse },
        401: { description: 'Missing or wrong webhook token.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    if (!(await requireWebhookToken(request, reply))) return reply;
    const parsed = webhookNotifyRequestSchema.safeParse(request.body);
    if (!parsed.success || !parsed.data.title.trim()) {
      return reply.code(400).send({ error: 'A notification needs a title (1–200 characters); body is optional (up to 2000 characters) and level is info or alert.' });
    }
    const item = await createNotification({
      source: 'webhook',
      level: parsed.data.level ?? 'info',
      title: parsed.data.title,
      body: parsed.data.body,
    });
    return reply.code(201).send(dashboardNotificationSchema.parse(item));
  });

  server.post('/api/v1/hooks/value', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Push a live value',
      description: 'Stores the latest value for a key; the Server page shows pushed values as live tiles. Requires the webhook token once one is set.',
      response: {
        200: { description: 'The stored value.', ...pushedValueObject },
        400: { description: 'Invalid payload.', ...errorResponse },
        401: { description: 'Missing or wrong webhook token.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    if (!(await requireWebhookToken(request, reply))) return reply;
    const parsed = webhookValueRequestSchema.safeParse(request.body);
    if (!parsed.success || !parsed.data.key.trim()) {
      return reply.code(400).send({ error: 'A value needs a key (1–64 characters) and a value (string up to 500 characters, or a number); label and unit are optional.' });
    }
    const entry = await pushedValuesStore.set({
      key: parsed.data.key,
      value: parsed.data.value,
      label: parsed.data.label,
      unit: parsed.data.unit,
    });
    return pushedValueSchema.parse(entry);
  });

  server.get('/api/v1/hooks/values', {
    schema: {
      tags: ['Webhooks'],
      summary: 'List pushed values',
      description: 'The latest pushed value per key, most recently updated first.',
      response: {
        200: {
          description: 'Current pushed values.',
          type: 'object',
          properties: { values: { type: 'array', items: pushedValueObject } },
          required: ['values'],
        },
      },
    },
  }, async () => pushedValuesResponseSchema.parse({ values: await pushedValuesStore.list() }));

  server.get('/api/v1/webhooks/settings', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Get webhook settings',
      description: 'Reports only whether a webhook token is set — the token itself is never returned.',
      response: { 200: { description: 'Webhook settings.', ...webhookSettingsObject } },
    },
  }, async () => webhookSettingsSchema.parse({ tokenSet: (await webhookTokenStore.loadHash()) !== null }));

  server.put('/api/v1/webhooks/settings', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Set or clear the webhook token',
      description: 'Stores only the SHA-256 hash of the token. Send { "token": null } to clear it and reopen the hook endpoints.',
      response: {
        200: { description: 'Webhook settings after the update.', ...webhookSettingsObject },
        400: { description: 'Invalid payload.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = webhookTokenUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Token must be 8–128 characters, or null to clear it.' });
    }
    await webhookTokenStore.setToken(parsed.data.token);
    return webhookSettingsSchema.parse({ tokenSet: parsed.data.token !== null });
  });
}
