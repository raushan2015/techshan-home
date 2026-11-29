/**
 * Navigation bridge for panel tiles. Some registry widgets are
 * buttons in their original home (the UPS / Server mini widgets open
 * their full pages; the calendar card can open Settings). Panels are
 * rendered inside the Dashboard, which owns the view state, so it
 * registers its handlers here on startup and the panel wrappers call
 * them — no prop drilling through the registry.
 *
 * Since the Settings Hub merge, "Settings" is a hub section: opening
 * settings navigates to the hub, optionally at a specific section
 * (the calendar tile lands on the Google Calendar section).
 */
import type { HubSectionId } from '../hub/hub-nav';

export type PanelNavHandlers = {
  go: (view: 'home' | 'ups' | 'server' | 'hub') => void;
  openSettings: (section?: HubSectionId) => void;
};

let handlers: PanelNavHandlers = {
  go: () => undefined,
  openSettings: () => undefined,
};

export function setPanelNav(next: PanelNavHandlers): void {
  handlers = next;
}

export const panelNav: PanelNavHandlers = {
  go: (view) => handlers.go(view),
  openSettings: (section) => handlers.openSettings(section),
};
