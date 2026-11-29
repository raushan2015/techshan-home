/**
 * Panel widget registry: attaches the Svelte component for every id
 * in `registry-data.ts`. The component map is a `Record` keyed by the
 * PanelWidgetId union, so forgetting a widget is a compile error, and
 * the runtime test asserts the two lists agree.
 *
 * Most entries point straight at the Phase 1–3 cards (they load their
 * own data and are layout-agnostic by design). The few cards that
 * need props or navigation go through the thin wrappers in
 * `./wrappers/` (see nav.ts for how navigation is bridged).
 */
import type { Component } from 'svelte';
import { PANEL_WIDGETS, type PanelWidgetId, type PanelWidgetMeta } from './registry-data';
import PomodoroCard from '../widgets/timers/PomodoroCard.svelte';
import QuickTimerCard from '../widgets/timers/QuickTimerCard.svelte';
import StopwatchCard from '../widgets/timers/StopwatchCard.svelte';
import CountdownCard from '../widgets/timers/CountdownCard.svelte';
import ChecklistCard from '../widgets/checklist/ChecklistCard.svelte';
import NoteCard from '../widgets/note/NoteCard.svelte';
import ClocksCard from '../widgets/clocks/ClocksCard.svelte';
import WordClockCard from '../widgets/wordclock/WordClockCard.svelte';
import TimeProgressCard from '../widgets/timeprogress/TimeProgressCard.svelte';
import AirQualityCard from '../widgets/airquality/AirQualityCard.svelte';
import RatesCard from '../widgets/rates/RatesCard.svelte';
import NewsCard from '../widgets/news/NewsCard.svelte';
import LiveValuesCard from '../notifications/LiveValuesCard.svelte';
import ClockCard from '../../components/ClockCard.svelte';
import PanelUpsMini from './wrappers/PanelUpsMini.svelte';
import PanelServerMini from './wrappers/PanelServerMini.svelte';
import PanelSunMoon from './wrappers/PanelSunMoon.svelte';
import PanelWeather from './wrappers/PanelWeather.svelte';
import PanelCalendar from './wrappers/PanelCalendar.svelte';
import WolCard from '../wol/WolCard.svelte';
import AiSessionsCard from '../aisessions/AiSessionsCard.svelte';
import CameraCard from '../camera/CameraCard.svelte';

export const PANEL_COMPONENTS: Record<PanelWidgetId, Component> = {
  'pomodoro': PomodoroCard,
  'quick-timer': QuickTimerCard,
  'stopwatch': StopwatchCard,
  'countdown': CountdownCard,
  'checklist': ChecklistCard,
  'note': NoteCard,
  'world-clocks': ClocksCard,
  'word-clock': WordClockCard,
  'time-progress': TimeProgressCard,
  'sun-moon': PanelSunMoon,
  'air-quality': AirQualityCard,
  'rates': RatesCard,
  'news': NewsCard,
  'ups-mini': PanelUpsMini,
  'server-mini': PanelServerMini,
  'live-values': LiveValuesCard,
  'clock': ClockCard,
  'weather': PanelWeather,
  'calendar': PanelCalendar,
  'wol': WolCard,
  'ai-sessions': AiSessionsCard,
  'camera': CameraCard,
};

export type PanelWidgetEntry = PanelWidgetMeta & { component: Component };

export const PANEL_REGISTRY: readonly PanelWidgetEntry[] = PANEL_WIDGETS.map((meta) => ({
  ...meta,
  component: PANEL_COMPONENTS[meta.id],
}));

export function registryEntry(id: string): PanelWidgetEntry | undefined {
  return PANEL_REGISTRY.find((entry) => entry.id === id);
}
