/**
 * Typed fetch client for the panel layout API (`/api/v1/layout`).
 * Types come from the shared contracts package.
 */
import type { LayoutDocument } from '@techshan/contracts/dashboard';

export type { LayoutDocument, LayoutItem, LayoutPage, LayoutSpan } from '@techshan/contracts/dashboard';

async function layoutRequest<T extends object>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
  });
  const result = (await response.json()) as T | { error?: string };
  if (!response.ok) {
    throw new Error('error' in result ? result.error || 'Layout request failed.' : 'Layout request failed.');
  }
  return result as T;
}

export function loadLayout(): Promise<LayoutDocument> {
  return layoutRequest<LayoutDocument>('/api/v1/layout');
}

export function saveLayout(document: LayoutDocument): Promise<LayoutDocument> {
  return layoutRequest<LayoutDocument>('/api/v1/layout', {
    method: 'PUT',
    body: JSON.stringify(document),
  });
}
