/**
 * UPS automation: a weekly scheduled battery self-test and one-shot
 * shutdown / restart timers.
 *
 * There is no separate scheduler process — `tickAutomation` is called
 * from the service polling loop (every 3 seconds) and simply checks the
 * persisted state in ups-settings.json. Timers therefore survive app
 * restarts: if a timer expired while the app was down, it fires on the
 * first tick after startup.
 *
 * Timer semantics (NUT instant commands):
 * - shutdown timer -> `shutdown.stayoff` (load off, stays off)
 * - restart timer  -> `shutdown.return`  (load off, returns when mains returns)
 */
import type { UpsAutomation, UpsTimerKind } from '@techshan/contracts/dashboard';
import { executeUpsCommand, UpsControlError } from './controls.js';
import { addUpsEvent, loadUpsStore, saveUpsStore } from './store.js';
import type { UpsActiveTimer } from './types.js';

export async function getUpsAutomation(): Promise<{ automation: UpsAutomation; activeTimer: UpsActiveTimer | null }> {
  const doc = await loadUpsStore();
  return { automation: doc.automation, activeTimer: doc.activeTimer };
}

export async function saveUpsSelfTest(selfTest: UpsAutomation['selfTest']): Promise<UpsAutomation> {
  const doc = await loadUpsStore();
  doc.automation = { selfTest };
  await saveUpsStore(doc);
  return doc.automation;
}

const TIMER_COMMANDS: Record<UpsTimerKind, UpsActiveTimer['command']> = {
  shutdown: 'shutdown.stayoff',
  restart: 'shutdown.return',
};

export async function startUpsTimer(kind: UpsTimerKind, minutes: number): Promise<UpsActiveTimer> {
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 24 * 60) {
    throw new UpsControlError('Timer must be between 1 minute and 24 hours.');
  }
  const doc = await loadUpsStore();
  const timer: UpsActiveTimer = {
    kind,
    command: TIMER_COMMANDS[kind],
    expiresAt: new Date(Date.now() + minutes * 60 * 1000).toISOString(),
  };
  doc.activeTimer = timer;
  await saveUpsStore(doc);
  await addUpsEvent('info', `${kind === 'shutdown' ? 'Shutdown' : 'Restart'} timer started: fires in ${minutes} min.`);
  return timer;
}

export async function cancelUpsTimer(): Promise<void> {
  const doc = await loadUpsStore();
  if (!doc.activeTimer) return;
  doc.activeTimer = null;
  await saveUpsStore(doc);
  await addUpsEvent('info', 'Pending UPS timer cancelled.');
}

/** Local YYYY-MM-DD, for "already ran today" checks. */
function localDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function selfTestDue(automation: UpsAutomation, lastSelfTestDate: string | null, now: Date): boolean {
  const { selfTest } = automation;
  if (!selfTest.enabled) return false;
  if (now.getDay() !== selfTest.weekday) return false;
  const [hours, minutes] = selfTest.time.split(':').map(Number);
  if (now.getHours() !== hours || now.getMinutes() !== minutes) return false;
  return lastSelfTestDate !== localDateKey(now);
}

/** Called once per polling cycle by the service loop. */
export async function tickAutomation(now: Date): Promise<void> {
  const doc = await loadUpsStore();

  // Expired one-shot timer: clear first so a failing command cannot
  // re-fire on every poll, then issue it.
  if (doc.activeTimer && new Date(doc.activeTimer.expiresAt).getTime() <= now.getTime()) {
    const timer = doc.activeTimer;
    doc.activeTimer = null;
    await saveUpsStore(doc);
    await executeUpsCommand(timer.command, {
      message: `${timer.kind === 'shutdown' ? 'Shutdown' : 'Restart'} timer expired — sent ${timer.command}.`,
    });
  }

  // Weekly self-test.
  if (selfTestDue(doc.automation, doc.lastSelfTestDate, now)) {
    doc.lastSelfTestDate = localDateKey(now);
    await saveUpsStore(doc);
    await executeUpsCommand('test.battery.start.quick', {
      type: 'self-test',
      message: 'Scheduled weekly battery self-test started.',
    });
  }
}
