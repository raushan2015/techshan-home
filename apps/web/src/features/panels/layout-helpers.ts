/**
 * Pure helpers for editing a panel layout document: item move / span
 * / add / remove and page add / rename / remove. Every function
 * returns a new array (inputs are never mutated) so the panels store
 * can swap state with a single assignment. Unit-tested in
 * `apps/web/test/panels-layout.test.ts`.
 */
import type { LayoutItem, LayoutPage, LayoutSpan } from '@techshan/contracts/dashboard';

export const ALLOWED_SPANS: readonly LayoutSpan[] = [3, 4, 6, 8, 12];
export const MAX_PAGES = 10;
export const MAX_ITEMS_PER_PAGE = 40;
export const MAX_PAGE_NAME_LENGTH = 40;

/** Nearest allowed span for an arbitrary number (ties go down). */
export function clampSpan(value: number): LayoutSpan {
  let best: LayoutSpan = ALLOWED_SPANS[0];
  for (const span of ALLOWED_SPANS) {
    if (Math.abs(span - value) < Math.abs(best - value)) best = span;
  }
  return best;
}

/** The next span in the cycle 3 → 4 → 6 → 8 → 12 → 3 … */
export function nextSpan(span: LayoutSpan): LayoutSpan {
  const index = ALLOWED_SPANS.indexOf(span);
  return ALLOWED_SPANS[(index + 1) % ALLOWED_SPANS.length];
}

/** Human label for a span, used on the editor's width button. */
export function spanLabel(span: LayoutSpan): string {
  if (span <= 3) return 'S';
  if (span <= 4) return 'M';
  if (span <= 6) return 'L';
  if (span <= 8) return 'XL';
  return 'Full';
}

export function moveItem(items: readonly LayoutItem[], instanceId: string, direction: -1 | 1): LayoutItem[] {
  const index = items.findIndex((item) => item.instanceId === instanceId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

export function setSpan(items: readonly LayoutItem[], instanceId: string, span: number): LayoutItem[] {
  const clamped = clampSpan(span);
  return items.map((item) => (item.instanceId === instanceId ? { ...item, span: clamped } : item));
}

export function addItem(
  items: readonly LayoutItem[],
  widgetId: string,
  span: LayoutSpan,
  makeInstanceId: () => string,
): LayoutItem[] {
  if (items.length >= MAX_ITEMS_PER_PAGE) return [...items];
  return [...items, { instanceId: makeInstanceId(), widgetId, span }];
}

export function removeItem(items: readonly LayoutItem[], instanceId: string): LayoutItem[] {
  return items.filter((item) => item.instanceId !== instanceId);
}

export function addPage(pages: readonly LayoutPage[], name: string, makePageId: () => string): LayoutPage[] {
  if (pages.length >= MAX_PAGES) return [...pages];
  const trimmed = name.trim().slice(0, MAX_PAGE_NAME_LENGTH) || 'Panel';
  return [...pages, { id: makePageId(), name: trimmed, items: [] }];
}

export function renamePage(pages: readonly LayoutPage[], pageId: string, name: string): LayoutPage[] {
  const trimmed = name.trim().slice(0, MAX_PAGE_NAME_LENGTH);
  if (!trimmed) return [...pages];
  return pages.map((page) => (page.id === pageId ? { ...page, name: trimmed } : page));
}

/** Removes a page, but never the last remaining one. */
export function removePage(pages: readonly LayoutPage[], pageId: string): LayoutPage[] {
  if (pages.length <= 1) return [...pages];
  return pages.filter((page) => page.id !== pageId);
}

/* ------------------------- masonry row packing ------------------------ */

/**
 * The panel grid packs tiles masonry-style: rows are a small fixed unit
 * and each tile spans as many rows as its measured content needs (see
 * PanelTile). These constants must match `.pnl-grid` in panels.css.
 */
export const PANEL_ROW_UNIT_PX = 4;
export const PANEL_GRID_GAP_PX = 16;

/**
 * Rows needed to fit `heightPx` of content: a span of N rows covers
 * N units plus the N-1 gaps between them, so this solves
 * N*unit + (N-1)*gap >= height for the smallest N (never below 1).
 */
export function rowSpanForHeight(
  heightPx: number,
  rowUnitPx: number = PANEL_ROW_UNIT_PX,
  gapPx: number = PANEL_GRID_GAP_PX,
): number {
  if (!Number.isFinite(heightPx) || heightPx <= 0) return 1;
  return Math.max(1, Math.ceil((heightPx + gapPx) / (rowUnitPx + gapPx)));
}

/** Span a tile reserves before its content is first measured (~360px). */
export const DEFAULT_TILE_ROW_SPAN = rowSpanForHeight(360);
