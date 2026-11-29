/**
 * Typed fetch client for the AI sessions API (`/api/v1/ai/*`):
 * the host's tmux sessions, read-only. Types from the contracts.
 */
import type { AiPaneTail, AiSessions } from '@techshan/contracts/dashboard';

export type { AiPane, AiSession, AiSessions, AiPaneTail } from '@techshan/contracts/dashboard';

async function aiRequest<T extends object>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: 'same-origin' });
  const result = (await response.json()) as T | { error?: string };
  if (!response.ok) {
    throw new Error('error' in result ? result.error || 'AI sessions request failed.' : 'AI sessions request failed.');
  }
  return result as T;
}

export function loadAiSessions(): Promise<AiSessions> {
  return aiRequest<AiSessions>('/api/v1/ai/sessions');
}

export function loadAiPaneTail(session: string, windowIndex?: number, paneIndex?: number): Promise<AiPaneTail> {
  const params = new URLSearchParams();
  if (windowIndex !== undefined) params.set('window', String(windowIndex));
  if (paneIndex !== undefined) params.set('pane', String(paneIndex));
  const query = params.toString();
  return aiRequest<AiPaneTail>(
    `/api/v1/ai/sessions/${encodeURIComponent(session)}/pane${query ? `?${query}` : ''}`,
  );
}
