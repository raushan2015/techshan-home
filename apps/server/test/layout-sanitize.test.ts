import { describe, expect, it } from 'vitest';
import { clampSpan, sanitizeLayout } from '../src/modules/layout/sanitize';
import { KNOWN_WIDGET_IDS } from '../src/modules/layout/widget-ids';

const known = new Set(['rates', 'news', 'checklist']);

function page(overrides: Record<string, unknown> = {}) {
  return { id: 'p1', name: 'Panel', items: [], ...overrides };
}

describe('clampSpan', () => {
  it('keeps allowed spans and clamps others to the nearest', () => {
    expect(clampSpan(3)).toBe(3);
    expect(clampSpan(12)).toBe(12);
    expect(clampSpan(5)).toBe(4);
    expect(clampSpan(7)).toBe(6);
    expect(clampSpan(1)).toBe(3);
    expect(clampSpan(99)).toBe(12);
  });
});

describe('sanitizeLayout', () => {
  it('accepts a clean document unchanged', () => {
    const doc = { pages: [page({ items: [{ instanceId: 'a', widgetId: 'rates', span: 4 }] })] };
    const { layout, errors } = sanitizeLayout(doc, known);
    expect(errors).toEqual([]);
    expect(layout).toEqual(doc);
  });

  it('drops items with unknown widget ids and clamps their spans', () => {
    const doc = {
      pages: [page({
        items: [
          { instanceId: 'a', widgetId: 'rates', span: 5 },
          { instanceId: 'b', widgetId: 'no-such-widget', span: 6 },
          { instanceId: 'c', widgetId: 'news', span: 6 },
        ],
      })],
    };
    const { layout, errors } = sanitizeLayout(doc, known);
    expect(errors).toEqual([]);
    expect(layout?.pages[0].items).toEqual([
      { instanceId: 'a', widgetId: 'rates', span: 4 },
      { instanceId: 'c', widgetId: 'news', span: 6 },
    ]);
  });

  it('rejects non-objects and empty page lists', () => {
    expect(sanitizeLayout(null, known).layout).toBeNull();
    expect(sanitizeLayout('nope', known).layout).toBeNull();
    expect(sanitizeLayout({ pages: [] }, known).errors.length).toBeGreaterThan(0);
  });

  it('rejects more than 10 pages and more than 40 items on a page', () => {
    const manyPages = { pages: Array.from({ length: 11 }, (_, i) => page({ id: `p${i}` })) };
    expect(sanitizeLayout(manyPages, known).layout).toBeNull();
    const manyItems = {
      pages: [page({ items: Array.from({ length: 41 }, (_, i) => ({ instanceId: `i${i}`, widgetId: 'rates', span: 3 })) })],
    };
    expect(sanitizeLayout(manyItems, known).layout).toBeNull();
  });

  it('rejects long page names, duplicate page ids and duplicate instance ids', () => {
    expect(sanitizeLayout({ pages: [page({ name: 'x'.repeat(41) })] }, known).layout).toBeNull();
    expect(sanitizeLayout({ pages: [page(), page()] }, known).layout).toBeNull();
    const dupItems = {
      pages: [page({
        items: [
          { instanceId: 'a', widgetId: 'rates', span: 3 },
          { instanceId: 'a', widgetId: 'news', span: 3 },
        ],
      })],
    };
    expect(sanitizeLayout(dupItems, known).layout).toBeNull();
  });

  it('knows every widget id the product ships', () => {
    // Spot-check the ids the web registry is built around.
    for (const id of ['pomodoro', 'checklist', 'rates', 'news', 'ups-mini', 'server-mini', 'live-values', 'clock', 'weather', 'calendar']) {
      expect(KNOWN_WIDGET_IDS.has(id)).toBe(true);
    }
  });
});
