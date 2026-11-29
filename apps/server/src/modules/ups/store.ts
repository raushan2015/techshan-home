/**
 * File persistence for the UPS module, following the same pattern as the
 * branding/weather modules: small JSON documents in the app `data/`
 * directory, written atomically (tmp file + rename), plus an append-only
 * NDJSON file for history samples.
 *
 * Files:
 * - ups-history.ndjson  one UpsHistorySample per line, kept for 30 days
 * - ups-events.json     { events: UpsEvent[], outages: UpsOutage[] }
 * - ups-settings.json   UpsStoreDoc (settings + automation + active timer)
 */
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  upsAutomationSchema,
  upsEventSchema,
  upsOutageSchema,
  upsSettingsSchema,
  type UpsEvent,
  type UpsOutage,
} from '@techshan/contracts/dashboard';
import { emptyUpsStoreDoc, type UpsHistorySample, type UpsStoreDoc } from './types.js';

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');
const historyFile = path.join(dataDirectory, 'ups-history.ndjson');
const eventsFile = path.join(dataDirectory, 'ups-events.json');
const settingsFile = path.join(dataDirectory, 'ups-settings.json');

export const HISTORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_EVENTS = 200;
const MAX_OUTAGES = 200;

/* ---------------------------------- JSON ---------------------------------- */

async function readJsonFile<T>(file: string, parse: (raw: unknown) => T, fallback: () => T): Promise<T> {
  try {
    return parse(JSON.parse(await readFile(file, 'utf8')));
  } catch {
    return fallback();
  }
}

async function writeJsonFile(file: string, value: unknown): Promise<void> {
  await mkdir(dataDirectory, { recursive: true });
  const temporaryFile = `${file}.${process.pid}.tmp`;
  await writeFile(temporaryFile, JSON.stringify(value, null, 2), 'utf8');
  await rename(temporaryFile, file);
}

/* --------------------------------- settings -------------------------------- */

const storeDocSchema = z.object({
  settings: upsSettingsSchema,
  automation: upsAutomationSchema,
  activeTimer: z
    .object({
      kind: z.enum(['shutdown', 'restart']),
      command: z.enum(['shutdown.stayoff', 'shutdown.return']),
      expiresAt: z.string(),
    })
    .nullable(),
  lastSelfTestDate: z.string().nullable(),
});

let storeCache: UpsStoreDoc | undefined;

export async function loadUpsStore(): Promise<UpsStoreDoc> {
  if (storeCache) return storeCache;
  storeCache = await readJsonFile(
    settingsFile,
    (raw) => storeDocSchema.parse(raw),
    () => emptyUpsStoreDoc(),
  );
  return storeCache;
}

export async function saveUpsStore(doc: UpsStoreDoc): Promise<UpsStoreDoc> {
  await writeJsonFile(settingsFile, doc);
  storeCache = doc;
  return doc;
}

/* ---------------------------------- events --------------------------------- */

const eventsDocSchema = z.object({
  events: z.array(upsEventSchema),
  outages: z.array(upsOutageSchema),
});

type UpsEventsDoc = z.infer<typeof eventsDocSchema>;

let eventsCache: UpsEventsDoc | undefined;

export async function loadUpsEvents(): Promise<UpsEventsDoc> {
  if (eventsCache) return eventsCache;
  eventsCache = await readJsonFile(eventsFile, (raw) => eventsDocSchema.parse(raw), () => ({ events: [], outages: [] }));
  return eventsCache;
}

async function saveUpsEvents(doc: UpsEventsDoc): Promise<void> {
  eventsCache = {
    events: doc.events.slice(0, MAX_EVENTS),
    outages: doc.outages.slice(0, MAX_OUTAGES),
  };
  await writeJsonFile(eventsFile, eventsCache);
}

let eventCounter = 0;

export async function addUpsEvent(type: UpsEvent['type'], message: string, at = new Date()): Promise<UpsEvent> {
  const doc = await loadUpsEvents();
  const event: UpsEvent = {
    id: `${at.getTime()}-${(eventCounter += 1)}`,
    time: at.toISOString(),
    type,
    message,
  };
  await saveUpsEvents({ ...doc, events: [event, ...doc.events] });
  return event;
}

/** Open a new outage record; returns its id so it can be closed later. */
export async function startUpsOutage(at = new Date()): Promise<UpsOutage> {
  const doc = await loadUpsEvents();
  const outage: UpsOutage = {
    id: `outage-${at.getTime()}`,
    startedAt: at.toISOString(),
    endedAt: null,
    durationSeconds: null,
    minBatteryVoltage: null,
  };
  await saveUpsEvents({ ...doc, outages: [outage, ...doc.outages] });
  return outage;
}

export async function updateOpenOutage(patch: Partial<Pick<UpsOutage, 'minBatteryVoltage'>>): Promise<void> {
  const doc = await loadUpsEvents();
  const open = doc.outages.find((outage) => outage.endedAt === null);
  if (!open) return;
  Object.assign(open, patch);
  await saveUpsEvents(doc);
}

export async function closeUpsOutage(at = new Date()): Promise<UpsOutage | null> {
  const doc = await loadUpsEvents();
  const open = doc.outages.find((outage) => outage.endedAt === null);
  if (!open) return null;
  open.endedAt = at.toISOString();
  open.durationSeconds = Math.max(0, Math.round((at.getTime() - new Date(open.startedAt).getTime()) / 1000));
  await saveUpsEvents(doc);
  return open;
}

/* ---------------------------------- history -------------------------------- */

const historySampleSchema = z.object({
  time: z.number(),
  inputVoltage: z.number().nullable(),
  outputVoltage: z.number().nullable(),
  loadPercent: z.number().nullable(),
  batteryVoltage: z.number().nullable(),
  batteryChargePercent: z.number().nullable(),
  onBattery: z.boolean(),
});

export async function appendHistorySample(sample: UpsHistorySample): Promise<void> {
  await mkdir(dataDirectory, { recursive: true });
  await appendFile(historyFile, `${JSON.stringify(sample)}\n`, 'utf8');
}

/** Read samples with `time >= sinceMs`, oldest first. */
export async function readHistorySamples(sinceMs: number): Promise<UpsHistorySample[]> {
  let raw: string;
  try {
    raw = await readFile(historyFile, 'utf8');
  } catch {
    return [];
  }
  const samples: UpsHistorySample[] = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      const parsed = historySampleSchema.parse(JSON.parse(line));
      if (parsed.time >= sinceMs) samples.push(parsed);
    } catch { /* skip a corrupt line rather than losing all history */ }
  }
  return samples.sort((a, b) => a.time - b.time);
}

/** Drop samples older than the retention window. Rewrites the file. */
export async function pruneHistory(nowMs = Date.now()): Promise<void> {
  const kept = await readHistorySamples(nowMs - HISTORY_RETENTION_MS);
  await mkdir(dataDirectory, { recursive: true });
  const temporaryFile = `${historyFile}.${process.pid}.tmp`;
  await writeFile(temporaryFile, kept.map((sample) => JSON.stringify(sample)).join('\n') + (kept.length ? '\n' : ''), 'utf8');
  await rename(temporaryFile, historyFile);
}
