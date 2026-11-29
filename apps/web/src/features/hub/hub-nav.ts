/**
 * Settings Hub navigation model: the sections shown in the hub's left
 * rail, in display order. The first ten are the hub's primary sections —
 * the merged Widgets and Panels pages plus the cards that used to live
 * on the standalone Widgets page and in the old Settings panel. The
 * last three keep the remaining old Settings sections (Google Calendar,
 * Immich Photos, Branding) reachable so nothing from the old panel is
 * lost.
 */
import {
  Bell,
  CalendarDays,
  Camera,
  CloudSun,
  Images,
  LayoutDashboard,
  LayoutGrid,
  Palette,
  PlugZap,
  Power,
  Terminal,
  Webhook,
  Zap,
} from '@lucide/svelte';

export type HubSectionId =
  | 'widgets'
  | 'panels'
  | 'ups-connection'
  | 'webhooks'
  | 'notifications'
  | 'automation'
  | 'weather'
  | 'wol'
  | 'camera'
  | 'ai-sessions'
  | 'calendar'
  | 'photos'
  | 'branding';

export type HubNavItem = {
  id: HubSectionId;
  label: string;
  icon: typeof LayoutGrid;
};

export const HUB_SECTIONS: HubNavItem[] = [
  { id: 'widgets', label: 'Widgets', icon: LayoutGrid },
  { id: 'panels', label: 'Panels', icon: LayoutDashboard },
  { id: 'ups-connection', label: 'UPS Connection', icon: PlugZap },
  { id: 'webhooks', label: 'Webhooks', icon: Webhook },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'automation', label: 'Automation', icon: Zap },
  { id: 'weather', label: 'Weather & Location', icon: CloudSun },
  { id: 'wol', label: 'Wake-on-LAN', icon: Power },
  { id: 'camera', label: 'Camera', icon: Camera },
  { id: 'ai-sessions', label: 'AI Sessions', icon: Terminal },
  { id: 'calendar', label: 'Google Calendar', icon: CalendarDays },
  { id: 'photos', label: 'Immich Photos', icon: Images },
  { id: 'branding', label: 'Branding', icon: Palette },
];

export function isHubSectionId(value: string): value is HubSectionId {
  return HUB_SECTIONS.some((item) => item.id === value);
}
