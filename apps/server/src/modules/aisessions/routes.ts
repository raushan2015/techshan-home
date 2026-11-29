/**
 * REST routes for the AI sessions widget, under `/api/v1/ai`:
 * a read-only listing of the host's tmux sessions and panes, plus a
 * short output tail for one pane. Everything degrades to the
 * contracts' `unavailable` state when tmux cannot be reached.
 */
import type { FastifyInstance } from 'fastify';
import type { AiPaneTail, AiSessions } from '@techshan/contracts/dashboard';
import { getAiPaneTail, getAiSessions } from './tmux.js';

const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] } as const;

const paneObject = {
  type: 'object',
  properties: {
    windowIndex: { type: 'number' },
    paneIndex: { type: 'number' },
    windowName: { type: 'string' },
    command: { type: 'string' },
    active: { type: 'boolean' },
  },
  required: ['windowIndex', 'paneIndex', 'windowName', 'command', 'active'],
} as const;

const sessionsResponse = {
  type: 'object',
  properties: {
    state: { type: 'string', enum: ['ready', 'unavailable'] },
    sessions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          attached: { type: 'boolean' },
          windowCount: { type: 'number' },
          lastActivityAt: nullableString,
          panes: { type: 'array', items: paneObject },
        },
        required: ['name', 'attached', 'windowCount', 'lastActivityAt', 'panes'],
      },
    },
    updatedAt: nullableString,
  },
  required: ['state', 'sessions', 'updatedAt'],
} as const;

const tailResponse = {
  type: 'object',
  properties: {
    state: { type: 'string', enum: ['ready', 'unavailable'] },
    session: { type: 'string' },
    lines: { type: 'array', items: { type: 'string' } },
    updatedAt: nullableString,
  },
  required: ['state', 'session', 'lines', 'updatedAt'],
} as const;

function parseIndex(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

export async function registerAiSessionRoutes(server: FastifyInstance): Promise<void> {
  server.get(
    '/api/v1/ai/sessions',
    {
      schema: {
        tags: ['AI Sessions'],
        summary: 'List the host tmux sessions (AI CLIs and work sessions).',
        response: { 200: sessionsResponse },
      },
    },
    async (): Promise<AiSessions> => getAiSessions(),
  );

  server.get(
    '/api/v1/ai/sessions/:session/pane',
    {
      schema: {
        tags: ['AI Sessions'],
        summary: 'Last lines of one tmux pane (defaults to the active pane).',
        response: { 200: tailResponse },
      },
    },
    async (request): Promise<AiPaneTail> => {
      const { session } = request.params as { session: string };
      const query = request.query as { window?: string; pane?: string };
      return getAiPaneTail(session, parseIndex(query.window), parseIndex(query.pane));
    },
  );
}
