/**
 * Panel widget catalogue — pure data, no component imports, so it can
 * be unit-tested in plain Node. `registry.ts` attaches the actual
 * Svelte components to these ids (exhaustively, via a Record keyed by
 * PanelWidgetId, so a missing component is a compile error).
 *
 * The ids MUST stay in sync with the server's known-widget list
 * (`apps/server/src/modules/layout/widget-ids.ts`): the server drops
 * layout items whose ids it does not know.
 */
import type { LayoutSpan } from '@techshan/contracts/dashboard';

export type PanelWidgetId =
  | 'pomodoro'
  | 'quick-timer'
  | 'stopwatch'
  | 'countdown'
  | 'checklist'
  | 'note'
  | 'world-clocks'
  | 'word-clock'
  | 'time-progress'
  | 'sun-moon'
  | 'air-quality'
  | 'rates'
  | 'news'
  | 'ups-mini'
  | 'server-mini'
  | 'live-values'
  | 'clock'
  | 'weather'
  | 'calendar'
  | 'wol'
  | 'ai-sessions'
  | 'camera';

export type PanelWidgetMeta = {
  id: PanelWidgetId;
  title: string;
  category: string;
  defaultSpan: LayoutSpan;
};

export const PANEL_WIDGETS: readonly PanelWidgetMeta[] = [
  // Timers & focus (Phase 3)
  { id: 'pomodoro', title: 'Pomodoro', category: 'Timers', defaultSpan: 4 },
  { id: 'quick-timer', title: 'Quick timer', category: 'Timers', defaultSpan: 4 },
  { id: 'stopwatch', title: 'Stopwatch', category: 'Timers', defaultSpan: 4 },
  { id: 'countdown', title: 'Countdown', category: 'Timers', defaultSpan: 4 },
  // Planner (Phase 3)
  { id: 'checklist', title: 'Daily checklist', category: 'Planner', defaultSpan: 4 },
  { id: 'note', title: 'Sticky note', category: 'Planner', defaultSpan: 4 },
  // Clocks & sky (Phase 3 + home)
  { id: 'clock', title: 'Clock', category: 'Clocks & sky', defaultSpan: 6 },
  { id: 'world-clocks', title: 'World clocks', category: 'Clocks & sky', defaultSpan: 4 },
  { id: 'word-clock', title: 'Word clock', category: 'Clocks & sky', defaultSpan: 4 },
  { id: 'time-progress', title: 'Time progress', category: 'Clocks & sky', defaultSpan: 4 },
  { id: 'sun-moon', title: 'Sun & moon', category: 'Clocks & sky', defaultSpan: 4 },
  // Home status (Phase 1/2 + home)
  { id: 'ups-mini', title: 'UPS summary', category: 'Home', defaultSpan: 6 },
  { id: 'server-mini', title: 'Server summary', category: 'Home', defaultSpan: 6 },
  { id: 'live-values', title: 'Live values', category: 'Home', defaultSpan: 6 },
  { id: 'weather', title: 'Weather', category: 'Home', defaultSpan: 6 },
  { id: 'calendar', title: 'Calendar events', category: 'Home', defaultSpan: 6 },
  { id: 'air-quality', title: 'Air quality', category: 'Home', defaultSpan: 4 },
  // Info (Phase 3)
  { id: 'rates', title: 'Exchange rates', category: 'Info', defaultSpan: 4 },
  { id: 'news', title: 'Headlines', category: 'Info', defaultSpan: 6 },
  // Home tools (Phase 5)
  { id: 'wol', title: 'Wake-on-LAN', category: 'Home', defaultSpan: 6 },
  { id: 'ai-sessions', title: 'AI sessions', category: 'Home', defaultSpan: 6 },
  { id: 'camera', title: 'Camera', category: 'Home', defaultSpan: 6 },
];

export const PANEL_WIDGET_IDS: ReadonlySet<string> = new Set(PANEL_WIDGETS.map((widget) => widget.id));

export function widgetMeta(id: string): PanelWidgetMeta | undefined {
  return PANEL_WIDGETS.find((widget) => widget.id === id);
}
