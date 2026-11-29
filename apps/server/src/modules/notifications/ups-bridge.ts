/**
 * UPS → notifications bridge.
 *
 * The UPS service already records mains transitions in its own event
 * log; this bridge mirrors the two transitions a household actually
 * wants pushed to the dashboard inbox — mains lost (alert) and mains
 * restored (info) — without coupling the UPS module to the inbox
 * beyond this one small call. The mapping is pure so it can be unit
 * tested with synthetic transitions; no real outage required.
 */
import type { DashboardNotification } from '@techshan/contracts/dashboard';
import type { UpsTransition } from '../ups/service.js';
import { notificationStore } from './service.js';
import type { NotificationStore, NewNotification } from './store.js';

/** Map a UPS transition to an inbox notification, or null to stay quiet. Pure. */
export function notificationForUpsTransition(
  transition: UpsTransition,
  message: string,
): NewNotification | null {
  switch (transition) {
    case 'mains-lost':
      return { source: 'ups', level: 'alert', title: 'Mains power lost', body: message };
    case 'mains-restored':
      return { source: 'ups', level: 'info', title: 'Mains power restored', body: message };
    default:
      return null;
  }
}

/**
 * Create the notification for a UPS transition, if the transition maps
 * to one. `store` is injectable for tests; production uses the shared
 * inbox store.
 */
export async function handleUpsTransition(
  transition: UpsTransition,
  message: string,
  store: NotificationStore = notificationStore,
): Promise<DashboardNotification | null> {
  const input = notificationForUpsTransition(transition, message);
  if (!input) return null;
  return store.add(input);
}
