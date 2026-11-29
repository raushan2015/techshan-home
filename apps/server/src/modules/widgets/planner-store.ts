/**
 * Planner persistence for the widget pack: the shared daily checklist,
 * one sticky note, and widget preferences (news feed URL, world-clock
 * zones). One small JSON document in the app `data/` directory, same
 * pattern as the notifications store.
 *
 * File: widgets-planner.json — PlannerState (see contracts)
 *
 * The checklist is a *daily* checklist: checks clear when the day rolls
 * over. The day is the household's local day, supplied by the client
 * (its own timezone) as a `YYYY-MM-DD` string; the server's local date
 * is the fallback for clients that do not send one.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  plannerStateSchema,
  type ChecklistItem,
  type PlannerState,
  type WidgetPrefs,
} from '@techshan/contracts/dashboard';

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');

export const DEFAULT_NEWS_FEED_URL = 'https://feeds.bbci.co.uk/news/world/rss.xml';
export const DEFAULT_WORLD_CLOCK_ZONES = ['Asia/Tokyo', 'Asia/Kathmandu'];

/** Format a date as a local `YYYY-MM-DD` day string. Pure. */
export function localDateString(at: Date = new Date()): string {
  const year = at.getFullYear();
  const month = String(at.getMonth() + 1).padStart(2, '0');
  const day = String(at.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function defaultPlannerState(today: string = localDateString()): PlannerState {
  return {
    checklist: { date: today, items: [] },
    note: { text: '', updatedAt: null },
    prefs: { newsFeedUrl: DEFAULT_NEWS_FEED_URL, worldClockZones: [...DEFAULT_WORLD_CLOCK_ZONES] },
  };
}

/**
 * Apply the daily reset: when the stored checklist belongs to another
 * day, the items stay but their checks clear and the date moves to
 * `today`. Returns the same reference when nothing changes. Pure.
 */
export function resetChecklistForDay(state: PlannerState, today: string): PlannerState {
  if (state.checklist.date === today) return state;
  return {
    ...state,
    checklist: {
      date: today,
      items: state.checklist.items.map((item) => ({ ...item, done: false })),
    },
  };
}

let itemCounter = 0;

/** Build a checklist item from validated input. Pure. */
export function buildChecklistItem(text: string, at: Date = new Date()): ChecklistItem {
  return {
    id: `${at.getTime()}-${(itemCounter += 1)}`,
    text: text.trim(),
    done: false,
    createdAt: at.toISOString(),
  };
}

export class PlannerStore {
  private readonly file: string;
  private readonly directory: string;
  private cache: PlannerState | undefined;

  constructor(directory: string = dataDirectory) {
    this.directory = directory;
    this.file = path.join(directory, 'widgets-planner.json');
  }

  /** Current state, with the daily checklist reset applied for `today`. */
  async get(today: string = localDateString()): Promise<PlannerState> {
    const loaded = await this.load();
    const state = resetChecklistForDay(loaded, today);
    if (state !== loaded) await this.save(state);
    return state;
  }

  async setChecklist(items: ChecklistItem[], today: string): Promise<PlannerState> {
    const state = resetChecklistForDay(await this.load(), today);
    const next: PlannerState = { ...state, checklist: { date: today, items } };
    await this.save(next);
    return next;
  }

  async setNote(text: string, at: Date = new Date()): Promise<PlannerState> {
    const state = await this.load();
    const next: PlannerState = { ...state, note: { text, updatedAt: at.toISOString() } };
    await this.save(next);
    return next;
  }

  async setPrefs(prefs: WidgetPrefs): Promise<PlannerState> {
    const state = await this.load();
    const next: PlannerState = { ...state, prefs };
    await this.save(next);
    return next;
  }

  private async load(): Promise<PlannerState> {
    if (this.cache) return this.cache;
    try {
      this.cache = plannerStateSchema.parse(JSON.parse(await readFile(this.file, 'utf8')));
    } catch {
      // A missing or damaged file behaves like a fresh planner; the
      // next save rewrites it.
      this.cache = defaultPlannerState();
    }
    return this.cache;
  }

  private async save(state: PlannerState): Promise<void> {
    this.cache = state;
    await mkdir(this.directory, { recursive: true });
    const temporaryFile = `${this.file}.${process.pid}.tmp`;
    await writeFile(temporaryFile, JSON.stringify(state, null, 2), 'utf8');
    await rename(temporaryFile, this.file);
  }
}

export const plannerStore = new PlannerStore();
