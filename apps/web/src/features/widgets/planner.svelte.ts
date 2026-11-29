/**
 * Shared planner state for the widget pack: the daily checklist, the
 * sticky note and widget prefs live in one server document so every
 * dashboard screen shows the same data. Cards read `planner.state`
 * and write through the methods here; writes update the local copy
 * optimistically and then reconcile with the server's response.
 */
import {
  loadPlanner,
  saveChecklist,
  saveNote,
  savePrefs,
  type ChecklistItem,
  type PlannerState,
  type WidgetPrefs,
} from '../../services/widgets-api';

/** The browser's local day as `YYYY-MM-DD` — the checklist's day. */
export function localToday(at: Date = new Date()): string {
  const year = at.getFullYear();
  const month = String(at.getMonth() + 1).padStart(2, '0');
  const day = String(at.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

class PlannerStore {
  state = $state<PlannerState | null>(null);
  error = $state<string | null>(null);

  #loading: Promise<void> | null = null;

  /** Load once; later calls are no-ops while a load is in flight or done. */
  load(): Promise<void> {
    if (this.state) return Promise.resolve();
    if (this.#loading) return this.#loading;
    this.#loading = (async () => {
      try {
        this.state = await loadPlanner(localToday());
        this.error = null;
      } catch {
        this.error = 'Planner is unavailable right now.';
      } finally {
        this.#loading = null;
      }
    })();
    return this.#loading;
  }

  async setChecklist(items: ChecklistItem[]): Promise<void> {
    if (this.state) this.state = { ...this.state, checklist: { date: localToday(), items } };
    try {
      this.state = await saveChecklist(localToday(), items);
      this.error = null;
    } catch {
      this.error = 'Could not save the checklist.';
    }
  }

  async setNote(text: string): Promise<void> {
    try {
      this.state = await saveNote(text);
      this.error = null;
    } catch {
      this.error = 'Could not save the note.';
    }
  }

  async setPrefs(prefs: WidgetPrefs): Promise<void> {
    if (this.state) this.state = { ...this.state, prefs };
    try {
      this.state = await savePrefs(prefs);
      this.error = null;
    } catch {
      this.error = 'Could not save widget preferences.';
    }
  }
}

export const planner = new PlannerStore();
