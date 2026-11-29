/**
 * Panels store: owns the layout document (loaded from and saved to
 * the server, so every screen in the home sees the same panels),
 * the active page, and the editor state.
 *
 * Editing is local and optimistic: tiles move/resize instantly in
 * memory, nothing is sent to the server until "Done", which PUTs the
 * whole document. If the save fails, a toast explains and the editor
 * stays open so the user can retry — the in-memory edits are kept.
 */
import type { LayoutDocument, LayoutPage } from '@techshan/contracts/dashboard';
import { loadLayout, saveLayout } from '../../services/layout-api';
import { toasts } from '../automation/toasts.svelte';
import { widgetMeta } from './registry-data';
import {
  addItem,
  addPage,
  moveItem,
  nextSpan,
  removeItem,
  removePage,
  renamePage,
  setSpan,
} from './layout-helpers';

let idCounter = 0;
function makeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

class PanelsStore {
  doc = $state<LayoutDocument | null>(null);
  activePageId = $state<string | null>(null);
  editing = $state(false);
  loadError = $state<string | null>(null);
  #loading: Promise<void> | null = null;

  readonly activePage = $derived(
    this.doc?.pages.find((page) => page.id === this.activePageId) ?? this.doc?.pages[0] ?? null,
  );

  /** Load once; later calls are no-ops while a document is present. */
  load(): Promise<void> {
    if (this.doc) return Promise.resolve();
    if (!this.#loading) {
      this.#loading = (async () => {
        try {
          const doc = await loadLayout();
          this.doc = doc;
          if (!this.activePageId || !doc.pages.some((page) => page.id === this.activePageId)) {
            this.activePageId = doc.pages[0]?.id ?? null;
          }
          this.loadError = null;
        } catch (error) {
          this.loadError = error instanceof Error ? error.message : 'Could not load the panel layout.';
        } finally {
          this.#loading = null;
        }
      })();
    }
    return this.#loading;
  }

  openPage(pageId: string): void {
    this.activePageId = pageId;
  }

  startEditing(): void {
    this.editing = true;
  }

  /** Save the whole document; leaves edit mode only on success. */
  async done(): Promise<void> {
    if (!this.doc) return;
    try {
      this.doc = await saveLayout(this.doc);
      this.editing = false;
      toasts.show({ title: 'Panel layout saved', body: 'Every screen in the home now shows this layout.' });
    } catch (error) {
      toasts.show({
        title: 'Could not save the panel layout',
        body: error instanceof Error ? error.message : 'The server rejected the layout. Your edits are still here — try Done again.',
        level: 'alert',
        timeoutMs: 12_000,
      });
    }
  }

  // -- item edits (active page) ------------------------------------

  #withActivePage(edit: (page: LayoutPage) => LayoutPage): void {
    if (!this.doc || !this.activePage) return;
    const activeId = this.activePage.id;
    this.doc = {
      pages: this.doc.pages.map((page) => (page.id === activeId ? edit(page) : page)),
    };
  }

  addWidget(widgetId: string): void {
    const meta = widgetMeta(widgetId);
    if (!meta) return;
    this.#withActivePage((page) => ({
      ...page,
      items: addItem(page.items, meta.id, meta.defaultSpan, () => makeId('item')),
    }));
  }

  removeWidget(instanceId: string): void {
    this.#withActivePage((page) => ({ ...page, items: removeItem(page.items, instanceId) }));
  }

  moveWidget(instanceId: string, direction: -1 | 1): void {
    this.#withActivePage((page) => ({ ...page, items: moveItem(page.items, instanceId, direction) }));
  }

  cycleWidgetSpan(instanceId: string): void {
    this.#withActivePage((page) => {
      const item = page.items.find((entry) => entry.instanceId === instanceId);
      if (!item) return page;
      return { ...page, items: setSpan(page.items, instanceId, nextSpan(item.span)) };
    });
  }

  // -- page edits ----------------------------------------------------

  addPanelPage(): void {
    if (!this.doc) return;
    const pages = addPage(this.doc.pages, `Panel ${this.doc.pages.length + 1}`, () => makeId('page'));
    if (pages.length === this.doc.pages.length) return;
    this.doc = { pages };
    this.activePageId = pages[pages.length - 1].id;
  }

  renameActivePage(name: string): void {
    if (!this.doc || !this.activePage) return;
    this.doc = { pages: renamePage(this.doc.pages, this.activePage.id, name) };
  }

  deleteActivePage(): void {
    if (!this.doc || !this.activePage) return;
    const pages = removePage(this.doc.pages, this.activePage.id);
    if (pages.length === this.doc.pages.length) return;
    this.doc = { pages };
    this.activePageId = pages[0]?.id ?? null;
  }
}

export const panelsStore = new PanelsStore();
