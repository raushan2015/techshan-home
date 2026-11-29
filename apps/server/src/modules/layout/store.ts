/**
 * Persistence for the custom panel layout: one small JSON document in
 * the app `data/` directory, same pattern as the planner store.
 *
 * File: panels-layout.json — LayoutDocument (see contracts)
 *
 * Default behaviour: when nothing has been saved yet, `get()` serves
 * the built-in starter layout WITHOUT writing it to disk. The file
 * only appears on the first explicit save (PUT), so a fresh install
 * keeps tracking future changes to the starter set.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LayoutDocument } from '@techshan/contracts/dashboard';
import { sanitizeLayout } from './sanitize.js';
import { KNOWN_WIDGET_IDS } from './widget-ids.js';

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');

/** The starter panel served until the household saves its own layout. Pure. */
export function defaultLayout(): LayoutDocument {
  return {
    pages: [
      {
        id: 'my-panel',
        name: 'My Panel',
        items: [
          { instanceId: 'starter-rates', widgetId: 'rates', span: 4 },
          { instanceId: 'starter-checklist', widgetId: 'checklist', span: 4 },
          { instanceId: 'starter-world-clocks', widgetId: 'world-clocks', span: 4 },
          { instanceId: 'starter-news', widgetId: 'news', span: 6 },
          { instanceId: 'starter-ups-mini', widgetId: 'ups-mini', span: 6 },
        ],
      },
    ],
  };
}

export class LayoutStore {
  private readonly file: string;
  private readonly directory: string;
  private cache: LayoutDocument | undefined;

  constructor(directory: string = dataDirectory) {
    this.directory = directory;
    this.file = path.join(directory, 'panels-layout.json');
  }

  /** The saved layout, or the starter layout when none was saved. */
  async get(): Promise<LayoutDocument> {
    if (this.cache) return this.cache;
    try {
      const parsed: unknown = JSON.parse(await readFile(this.file, 'utf8'));
      const { layout } = sanitizeLayout(parsed, KNOWN_WIDGET_IDS);
      this.cache = layout ?? defaultLayout();
    } catch {
      // Missing file = fresh install: serve the starter layout
      // without persisting it (see module comment).
      this.cache = defaultLayout();
    }
    return this.cache;
  }

  /** Persist an already-sanitised layout document. */
  async set(layout: LayoutDocument): Promise<LayoutDocument> {
    this.cache = layout;
    await mkdir(this.directory, { recursive: true });
    const temporaryFile = `${this.file}.${process.pid}.tmp`;
    await writeFile(temporaryFile, JSON.stringify(layout, null, 2), 'utf8');
    await rename(temporaryFile, this.file);
    return layout;
  }
}

export const layoutStore = new LayoutStore();
