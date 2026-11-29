/**
 * Typed fetch client for the widget pack API (`/api/v1/widgets/*`).
 * Types come from the shared contracts package.
 */
import type {
  AirQuality,
  ChecklistItem,
  ExchangeRates,
  PlannerState,
  WidgetNews,
  WidgetPrefs,
} from '@techshan/contracts/dashboard';

export type { AirQuality, ChecklistItem, ExchangeRates, PlannerState, WidgetNews, WidgetPrefs };

async function widgetsRequest<T extends object>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
  });
  const result = (await response.json()) as T | { error?: string };
  if (!response.ok) {
    throw new Error('error' in result ? result.error || 'Widget request failed.' : 'Widget request failed.');
  }
  return result as T;
}

export function loadPlanner(today: string): Promise<PlannerState> {
  return widgetsRequest<PlannerState>(`/api/v1/widgets/planner?today=${encodeURIComponent(today)}`);
}

export function saveChecklist(today: string, items: ChecklistItem[]): Promise<PlannerState> {
  return widgetsRequest<PlannerState>('/api/v1/widgets/planner/checklist', {
    method: 'PUT',
    body: JSON.stringify({ today, items }),
  });
}

export function saveNote(text: string): Promise<PlannerState> {
  return widgetsRequest<PlannerState>('/api/v1/widgets/planner/note', {
    method: 'PUT',
    body: JSON.stringify({ text }),
  });
}

export function savePrefs(prefs: WidgetPrefs): Promise<PlannerState> {
  return widgetsRequest<PlannerState>('/api/v1/widgets/planner/prefs', {
    method: 'PUT',
    body: JSON.stringify(prefs),
  });
}

export function loadAirQuality(): Promise<AirQuality> {
  return widgetsRequest<AirQuality>('/api/v1/widgets/air-quality');
}

export function loadRates(): Promise<ExchangeRates> {
  return widgetsRequest<ExchangeRates>('/api/v1/widgets/rates');
}

export function loadNews(): Promise<WidgetNews> {
  return widgetsRequest<WidgetNews>('/api/v1/widgets/news');
}
