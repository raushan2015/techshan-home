/**
 * Pure sanitising for panel layout documents arriving from clients
 * (PUT bodies) or from disk (a hand-edited / damaged store file).
 *
 * Hard problems make the document invalid and are reported in
 * `errors`: not an object, no pages, more than 10 pages, more than
 * 40 items on a page, a page name over 40 chars, duplicate page ids,
 * duplicate instance ids within a page, or structurally wrong fields.
 *
 * Soft problems are repaired silently: items whose widgetId is not in
 * `knownWidgetIds` are dropped, and numeric spans are clamped into
 * the nearest allowed span. This keeps one stale widget id (e.g. a
 * widget removed in a later release) from bricking a saved layout.
 */
import type { LayoutDocument, LayoutItem, LayoutPage, LayoutSpan } from '@techshan/contracts/dashboard';

export const ALLOWED_SPANS: readonly LayoutSpan[] = [3, 4, 6, 8, 12];
export const MAX_PAGES = 10;
export const MAX_ITEMS_PER_PAGE = 40;
export const MAX_PAGE_NAME_LENGTH = 40;

export type SanitizeResult = {
  layout: LayoutDocument | null;
  errors: string[];
};

/** Nearest allowed span for an arbitrary number (ties go down). Pure. */
export function clampSpan(value: number): LayoutSpan {
  let best: LayoutSpan = ALLOWED_SPANS[0];
  for (const span of ALLOWED_SPANS) {
    if (Math.abs(span - value) < Math.abs(best - value)) best = span;
  }
  return best;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeItem(raw: unknown, knownWidgetIds: ReadonlySet<string>): LayoutItem | null {
  if (!isRecord(raw)) return null;
  const { instanceId, widgetId, span } = raw;
  if (typeof instanceId !== 'string' || instanceId.length === 0 || instanceId.length > 80) return null;
  if (typeof widgetId !== 'string' || !knownWidgetIds.has(widgetId)) return null;
  if (typeof span !== 'number' || !Number.isFinite(span)) return null;
  return { instanceId, widgetId, span: clampSpan(span) };
}

export function sanitizeLayout(input: unknown, knownWidgetIds: ReadonlySet<string>): SanitizeResult {
  const errors: string[] = [];
  if (!isRecord(input) || !Array.isArray(input.pages)) {
    return { layout: null, errors: ['Layout must be an object with a pages array.'] };
  }
  if (input.pages.length === 0) errors.push('Layout must contain at least one page.');
  if (input.pages.length > MAX_PAGES) errors.push(`Layout may contain at most ${MAX_PAGES} pages.`);

  const pageIds = new Set<string>();
  const pages: LayoutPage[] = [];

  input.pages.forEach((rawPage, pageIndex) => {
    const label = `Page ${pageIndex + 1}`;
    if (!isRecord(rawPage)) {
      errors.push(`${label} is not an object.`);
      return;
    }
    const { id, name, items } = rawPage;
    if (typeof id !== 'string' || id.length === 0 || id.length > 80) {
      errors.push(`${label} has an invalid id.`);
      return;
    }
    if (pageIds.has(id)) errors.push(`Duplicate page id "${id}".`);
    pageIds.add(id);
    if (typeof name !== 'string' || name.trim().length === 0) {
      errors.push(`${label} has an empty name.`);
      return;
    }
    if (name.length > MAX_PAGE_NAME_LENGTH) {
      errors.push(`${label} name exceeds ${MAX_PAGE_NAME_LENGTH} characters.`);
      return;
    }
    if (!Array.isArray(items)) {
      errors.push(`${label} items must be an array.`);
      return;
    }
    if (items.length > MAX_ITEMS_PER_PAGE) {
      errors.push(`${label} has more than ${MAX_ITEMS_PER_PAGE} items.`);
      return;
    }
    const instanceIds = new Set<string>();
    const cleanItems: LayoutItem[] = [];
    for (const rawItem of items) {
      const item = sanitizeItem(rawItem, knownWidgetIds);
      if (!item) continue;
      if (instanceIds.has(item.instanceId)) {
        errors.push(`${label} has a duplicate item id "${item.instanceId}".`);
        continue;
      }
      instanceIds.add(item.instanceId);
      cleanItems.push(item);
    }
    pages.push({ id, name, items: cleanItems });
  });

  if (errors.length > 0) return { layout: null, errors };
  return { layout: { pages }, errors: [] };
}
