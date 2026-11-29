import { describe, expect, it } from 'vitest';
import { PANEL_WIDGETS, PANEL_WIDGET_IDS, widgetMeta } from '../src/features/panels/registry-data';
import { PANEL_COMPONENTS, PANEL_REGISTRY } from '../src/features/panels/registry';
import { ALLOWED_SPANS } from '../src/features/panels/layout-helpers';

/** The 13 Phase-3 widget-pack cards that must always be panel-ready. */
const PHASE3_IDS = [
  'pomodoro', 'quick-timer', 'stopwatch', 'countdown',
  'checklist', 'note', 'world-clocks', 'word-clock', 'time-progress',
  'sun-moon', 'air-quality', 'rates', 'news',
];

describe('panel widget registry data', () => {
  it('has unique ids with titles, categories and allowed default spans', () => {
    const ids = PANEL_WIDGETS.map((widget) => widget.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const widget of PANEL_WIDGETS) {
      expect(widget.title.length).toBeGreaterThan(0);
      expect(widget.category.length).toBeGreaterThan(0);
      expect(ALLOWED_SPANS).toContain(widget.defaultSpan);
    }
  });

  it('includes all 13 Phase-3 widgets plus the Phase 1/2, home and Phase 5 cards', () => {
    for (const id of PHASE3_IDS) expect(PANEL_WIDGET_IDS.has(id)).toBe(true);
    for (const id of ['ups-mini', 'server-mini', 'live-values', 'clock', 'weather', 'calendar', 'wol', 'ai-sessions', 'camera']) {
      expect(PANEL_WIDGET_IDS.has(id)).toBe(true);
    }
    expect(PANEL_WIDGETS).toHaveLength(22);
  });

  it('looks metadata up by id', () => {
    expect(widgetMeta('rates')?.title).toBe('Exchange rates');
    expect(widgetMeta('no-such-widget')).toBeUndefined();
  });
});

describe('panel widget registry components', () => {
  it('attaches a component to every catalogue entry', () => {
    expect(PANEL_REGISTRY).toHaveLength(PANEL_WIDGETS.length);
    for (const entry of PANEL_REGISTRY) {
      expect(entry.component).toBeDefined();
      expect(PANEL_COMPONENTS[entry.id]).toBe(entry.component);
    }
  });
});
