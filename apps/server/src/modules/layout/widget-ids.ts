/**
 * Widget ids the panel layout may reference. This list MUST stay in
 * sync with the web widget registry
 * (`apps/web/src/features/panels/registry-data.ts`): the server cannot
 * import web code, so the ids are duplicated here deliberately. The
 * web registry test pins the web list; if a widget is added there, add
 * its id here too or saved panels will drop it as unknown.
 */
export const KNOWN_WIDGET_IDS: ReadonlySet<string> = new Set([
  // Phase 3 widget pack
  'pomodoro',
  'quick-timer',
  'stopwatch',
  'countdown',
  'checklist',
  'note',
  'world-clocks',
  'word-clock',
  'time-progress',
  'sun-moon',
  'air-quality',
  'rates',
  'news',
  // Phase 5 home tools
  'wol',
  'ai-sessions',
  'camera',
  // Phase 1/2 self-contained cards
  'ups-mini',
  'server-mini',
  'live-values',
  // Home dashboard cards (pass-props only, wrapped on the web side)
  'clock',
  'weather',
  'calendar',
]);
