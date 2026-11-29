/**
 * REST routes for the custom panel layout, under `/api/v1/layout`.
 * The whole document is read and written as one unit: the editor
 * loads it once, rearranges locally, and saves on "Done".
 *
 * PUT bodies go through the pure `sanitizeLayout`: structural
 * problems are a 400 with the collected messages; unknown widget ids
 * are dropped and spans clamped (see sanitize.ts).
 */
import type { FastifyInstance } from 'fastify';
import { layoutDocumentSchema } from '@techshan/contracts/dashboard';
import { sanitizeLayout } from './sanitize.js';
import { layoutStore } from './store.js';
import { KNOWN_WIDGET_IDS } from './widget-ids.js';

const errorResponse = {
  type: 'object',
  properties: { error: { type: 'string' } },
  required: ['error'],
} as const;

const layoutItemObject = {
  type: 'object',
  properties: {
    instanceId: { type: 'string' },
    widgetId: { type: 'string' },
    span: { type: 'number', enum: [3, 4, 6, 8, 12] },
  },
  required: ['instanceId', 'widgetId', 'span'],
} as const;

const layoutResponse = {
  type: 'object',
  properties: {
    pages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          items: { type: 'array', items: layoutItemObject },
        },
        required: ['id', 'name', 'items'],
      },
    },
  },
  required: ['pages'],
} as const;

export async function registerLayoutRoutes(server: FastifyInstance) {
  server.get('/api/v1/layout', {
    schema: {
      tags: ['Panels'],
      summary: 'Get the custom panel layout',
      description: 'Returns the saved panel layout, or the built-in starter layout when none has been saved yet.',
      response: { 200: { description: 'Panel layout document.', ...layoutResponse } },
    },
  }, async () => layoutDocumentSchema.parse(await layoutStore.get()));

  server.put('/api/v1/layout', {
    schema: {
      tags: ['Panels'],
      summary: 'Save the custom panel layout',
      description: 'Replaces the whole layout document. Unknown widget ids are dropped and spans clamped; structural problems are rejected with 400.',
      response: {
        200: { description: 'Saved panel layout document.', ...layoutResponse },
        400: { description: 'Invalid layout document.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const { layout, errors } = sanitizeLayout(request.body, KNOWN_WIDGET_IDS);
    if (!layout) return reply.code(400).send({ error: errors.join(' ') });
    return layoutDocumentSchema.parse(await layoutStore.set(layout));
  });
}
