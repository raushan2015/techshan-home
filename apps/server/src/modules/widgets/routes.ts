/**
 * REST routes for the widget pack, under `/api/v1/widgets`:
 * the shared planner (daily checklist, sticky note, widget prefs) and
 * the cached proxy reads for air quality, exchange rates and news.
 * External providers are only contacted through the proxy services,
 * which cache and map failures onto the contracts' state fields.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  airQualitySchema,
  exchangeRatesSchema,
  plannerChecklistUpdateSchema,
  plannerNoteUpdateSchema,
  plannerStateSchema,
  widgetNewsSchema,
  widgetPrefsSchema,
} from '@techshan/contracts/dashboard';
import { localDateString, plannerStore } from './planner-store.js';
import { getAirQuality } from './air-quality.js';
import { getExchangeRates } from './rates.js';
import { getNews } from './news.js';

const errorResponse = {
  type: 'object',
  properties: { error: { type: 'string' } },
  required: ['error'],
} as const;

const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] } as const;
const nullableNumber = { anyOf: [{ type: 'number' }, { type: 'null' }] } as const;

const checklistItemObject = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    text: { type: 'string' },
    done: { type: 'boolean' },
    createdAt: { type: 'string' },
  },
  required: ['id', 'text', 'done', 'createdAt'],
} as const;

const plannerStateResponse = {
  type: 'object',
  properties: {
    checklist: {
      type: 'object',
      properties: {
        date: { type: 'string' },
        items: { type: 'array', items: checklistItemObject },
      },
      required: ['date', 'items'],
    },
    note: {
      type: 'object',
      properties: { text: { type: 'string' }, updatedAt: nullableString },
      required: ['text', 'updatedAt'],
    },
    prefs: {
      type: 'object',
      properties: {
        newsFeedUrl: { type: 'string' },
        worldClockZones: { type: 'array', items: { type: 'string' } },
      },
      required: ['newsFeedUrl', 'worldClockZones'],
    },
  },
  required: ['checklist', 'note', 'prefs'],
} as const;

const airQualityResponse = {
  type: 'object',
  properties: {
    state: { type: 'string', enum: ['ready', 'not-configured', 'unavailable'] },
    location: {
      anyOf: [
        {
          type: 'object',
          properties: {
            label: { type: 'string' },
            latitude: { type: 'number' },
            longitude: { type: 'number' },
            timezone: { type: 'string' },
          },
          required: ['label', 'latitude', 'longitude'],
        },
        { type: 'null' },
      ],
    },
    europeanAqi: nullableNumber,
    pm25: nullableNumber,
    pm10: nullableNumber,
    ozone: nullableNumber,
    nitrogenDioxide: nullableNumber,
    updatedAt: nullableString,
  },
  required: ['state', 'location', 'europeanAqi', 'pm25', 'pm10', 'ozone', 'nitrogenDioxide', 'updatedAt'],
} as const;

const exchangeRatesResponse = {
  type: 'object',
  properties: {
    state: { type: 'string', enum: ['ready', 'unavailable'] },
    base: { type: 'string', enum: ['JPY'] },
    date: nullableString,
    rates: {
      type: 'object',
      properties: { NPR: nullableNumber, USD: nullableNumber, EUR: nullableNumber },
      required: ['NPR', 'USD', 'EUR'],
    },
    updatedAt: nullableString,
  },
  required: ['state', 'base', 'date', 'rates', 'updatedAt'],
} as const;

const newsItemObject = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    link: { type: 'string' },
    publishedAt: nullableString,
    source: nullableString,
  },
  required: ['title', 'link', 'publishedAt', 'source'],
} as const;

const widgetNewsResponse = {
  type: 'object',
  properties: {
    state: { type: 'string', enum: ['ready', 'unavailable'] },
    feedUrl: { type: 'string' },
    items: { type: 'array', items: newsItemObject },
    hackerNews: { type: 'array', items: newsItemObject },
    updatedAt: nullableString,
  },
  required: ['state', 'feedUrl', 'items', 'hackerNews', 'updatedAt'],
} as const;

const todaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** The client's local day when supplied and valid, else the server's. */
function resolveToday(query: unknown): string {
  const candidate = (query as { today?: unknown } | undefined)?.today;
  const parsed = todaySchema.safeParse(candidate);
  return parsed.success ? parsed.data : localDateString();
}

export async function registerWidgetRoutes(server: FastifyInstance) {
  server.get('/api/v1/widgets/planner', {
    schema: {
      tags: ['Widgets'],
      summary: 'Get the shared widget planner state',
      description: 'Returns the daily checklist (checks reset when the supplied local day differs from the stored one), the sticky note, and widget preferences.',
      querystring: {
        type: 'object',
        properties: { today: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'The client local day, YYYY-MM-DD.' } },
      },
      response: { 200: { description: 'Planner state.', ...plannerStateResponse } },
    },
  }, async (request) => plannerStateSchema.parse(await plannerStore.get(resolveToday(request.query))));

  server.put('/api/v1/widgets/planner/checklist', {
    schema: {
      tags: ['Widgets'],
      summary: 'Replace the daily checklist items',
      description: 'Stores the full item list for the supplied local day and returns the refreshed planner state.',
      response: {
        200: { description: 'Refreshed planner state.', ...plannerStateResponse },
        400: { description: 'Invalid checklist payload.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = plannerChecklistUpdateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid checklist.' });
    const state = await plannerStore.setChecklist(parsed.data.items, parsed.data.today);
    return plannerStateSchema.parse(state);
  });

  server.put('/api/v1/widgets/planner/note', {
    schema: {
      tags: ['Widgets'],
      summary: 'Save the shared sticky note',
      response: {
        200: { description: 'Refreshed planner state.', ...plannerStateResponse },
        400: { description: 'Invalid note payload.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = plannerNoteUpdateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid note.' });
    await plannerStore.setNote(parsed.data.text);
    return plannerStateSchema.parse(await plannerStore.get());
  });

  server.put('/api/v1/widgets/planner/prefs', {
    schema: {
      tags: ['Widgets'],
      summary: 'Save widget preferences',
      description: 'Stores the news feed URL and world-clock zones, and returns the refreshed planner state.',
      response: {
        200: { description: 'Refreshed planner state.', ...plannerStateResponse },
        400: { description: 'Invalid preferences.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = widgetPrefsSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid widget preferences.' });
    await plannerStore.setPrefs(parsed.data);
    return plannerStateSchema.parse(await plannerStore.get());
  });

  server.get('/api/v1/widgets/air-quality', {
    schema: {
      tags: ['Widgets'],
      summary: 'Get air quality for the weather location',
      description: 'European AQI and particulates from Open-Meteo, proxied and cached for 30 minutes. State is not-configured until a weather location is set.',
      response: { 200: { description: 'Air quality reading and state.', ...airQualityResponse } },
    },
  }, async () => airQualitySchema.parse(await getAirQuality()));

  server.get('/api/v1/widgets/rates', {
    schema: {
      tags: ['Widgets'],
      summary: 'Get JPY exchange rates',
      description: 'JPY against NPR, USD and EUR from Frankfurter (ECB reference rates), proxied and cached for 6 hours.',
      response: { 200: { description: 'Exchange rates and state.', ...exchangeRatesResponse } },
    },
  }, async () => exchangeRatesSchema.parse(await getExchangeRates()));

  server.get('/api/v1/widgets/news', {
    schema: {
      tags: ['Widgets'],
      summary: 'Get widget headlines',
      description: 'Headlines from the configured RSS/Atom feed plus the Hacker News top stories, proxied and cached for 15 minutes.',
      response: { 200: { description: 'Headlines and state.', ...widgetNewsResponse } },
    },
  }, async () => widgetNewsSchema.parse(await getNews()));
}
