/**
 * Minimal toast stack for the automation rules (the app had no toast
 * mechanism before Phase 2). Toasts auto-dismiss; a toast with an
 * `action` runs the registered handler when clicked — the Dashboard
 * wires 'inbox' to opening the notification inbox.
 */
import type { NotificationLevel } from '@techshan/contracts/dashboard';

export type ToastAction = 'inbox';

export type Toast = {
  id: number;
  title: string;
  body: string | null;
  level: NotificationLevel;
  action: ToastAction | null;
};

const MAX_TOASTS = 4;
const DEFAULT_TIMEOUT_MS = 9_000;

class ToastsStore {
  toasts = $state<Toast[]>([]);

  #nextId = 1;
  #timers = new Map<number, ReturnType<typeof setTimeout>>();
  #actionHandler: ((action: ToastAction) => void) | null = null;

  /** Register what clicking an actionable toast does (set by the Dashboard). */
  setActionHandler(handler: (action: ToastAction) => void): void {
    this.#actionHandler = handler;
  }

  show(input: {
    title: string;
    body?: string | null;
    level?: NotificationLevel;
    action?: ToastAction | null;
    timeoutMs?: number;
  }): number {
    const id = this.#nextId;
    this.#nextId += 1;
    const toast: Toast = {
      id,
      title: input.title,
      body: input.body ?? null,
      level: input.level ?? 'info',
      action: input.action ?? null,
    };
    this.toasts = [...this.toasts.slice(-(MAX_TOASTS - 1)), toast];
    const timeout = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (timeout > 0) {
      this.#timers.set(id, setTimeout(() => this.dismiss(id), timeout));
    }
    return id;
  }

  dismiss(id: number): void {
    const timer = this.#timers.get(id);
    if (timer) clearTimeout(timer);
    this.#timers.delete(id);
    this.toasts = this.toasts.filter((toast) => toast.id !== id);
  }

  /** A toast was clicked: run its action (if any) and dismiss it. */
  activate(toast: Toast): void {
    if (toast.action) this.#actionHandler?.(toast.action);
    this.dismiss(toast.id);
  }
}

export const toasts = new ToastsStore();
