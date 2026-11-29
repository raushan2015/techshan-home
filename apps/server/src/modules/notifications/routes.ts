/**
 * REST routes for the notification inbox, under `/api/v1/notifications`.
 * Producers (webhooks, UPS) write through the service; these routes are
 * the reading/managing side used by the dashboard bell.
 */
import type { FastifyInstance } from 'fastify';
import { notificationsResponseSchema } from '@techshan/contracts/dashboard';
import { getNotifications, notificationStore } from './service.js';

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

const notificationsResponse = {
  type: 'object',
  properties: {
    notifications: { type: 'array', items: notificationObject },
    unreadCount: { type: 'number' },
  },
  required: ['notifications', 'unreadCount'],
} as const;

export async function registerNotificationRoutes(server: FastifyInstance) {
  server.get('/api/v1/notifications', {
    schema: {
      tags: ['Notifications'],
      summary: 'List notifications',
      description: 'The shared notification inbox, newest first, with the unread count for the bell badge.',
      response: { 200: { description: 'Notifications and unread count.', ...notificationsResponse } },
    },
  }, async () => notificationsResponseSchema.parse(await getNotifications()));

  server.post('/api/v1/notifications/:id/read', {
    schema: {
      tags: ['Notifications'],
      summary: 'Mark one notification as read',
      response: {
        200: { description: 'The refreshed inbox.', ...notificationsResponse },
        404: { description: 'No notification with that id.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!(await notificationStore.markRead(id))) {
      return reply.code(404).send({ error: 'Notification not found.' });
    }
    return notificationsResponseSchema.parse(await getNotifications());
  });

  server.post('/api/v1/notifications/read-all', {
    schema: {
      tags: ['Notifications'],
      summary: 'Mark all notifications as read',
      response: { 200: { description: 'The refreshed inbox.', ...notificationsResponse } },
    },
  }, async () => {
    await notificationStore.markAllRead();
    return notificationsResponseSchema.parse(await getNotifications());
  });

  server.delete('/api/v1/notifications', {
    schema: {
      tags: ['Notifications'],
      summary: 'Clear all notifications',
      description: 'Removes every notification, read and unread. The web UI confirms before calling this.',
      response: { 200: { description: 'The refreshed (empty) inbox.', ...notificationsResponse } },
    },
  }, async () => {
    await notificationStore.clear();
    return notificationsResponseSchema.parse(await getNotifications());
  });
}
