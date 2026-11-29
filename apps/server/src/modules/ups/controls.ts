/**
 * UPS controls: validated wrappers around NUT instant commands.
 *
 * Commands that cut power (`load.off`, `shutdown.*` starts) are classed
 * as dangerous and require an explicit confirmation from the caller —
 * the API route enforces that before calling in here (defence in depth:
 * it is checked again in this file).
 */
import type { UpsEvent } from '@techshan/contracts/dashboard';
import { instantCommand } from './nut-client.js';
import { getActiveNutConfig } from './connection.js';
import { addUpsEvent } from './store.js';

export const UPS_COMMANDS = [
  'beeper.toggle',
  'test.battery.start.quick',
  'load.on',
  'load.off',
  'shutdown.return',
  'shutdown.stayoff',
  'shutdown.stop',
] as const;

export type UpsCommand = (typeof UPS_COMMANDS)[number];

/** Commands that remove power from the load and need confirmation. */
export const DANGEROUS_COMMANDS: ReadonlySet<string> = new Set([
  'load.off',
  'shutdown.return',
  'shutdown.stayoff',
]);

export class UpsControlError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'UpsControlError';
    this.statusCode = statusCode;
  }
}

export function isUpsCommand(value: string): value is UpsCommand {
  return (UPS_COMMANDS as readonly string[]).includes(value);
}

/** Send one instant command to the UPS and record it in the event log. */
export async function executeUpsCommand(
  command: UpsCommand,
  event?: { type?: UpsEvent['type']; message?: string },
): Promise<void> {
  await instantCommand(command, getActiveNutConfig());
  await addUpsEvent(event?.type ?? 'control', event?.message ?? `Control sent: ${command}.`);
}

/**
 * Validate and run a control requested through the API.
 * Throws UpsControlError (400) for unknown commands or missing
 * confirmation on dangerous ones, and propagates NutError (→ 502).
 */
export async function runUpsControl(command: string, confirm: boolean): Promise<{ command: UpsCommand }> {
  if (!isUpsCommand(command)) {
    throw new UpsControlError(`Unknown UPS command: ${command}`);
  }
  if (DANGEROUS_COMMANDS.has(command) && !confirm) {
    throw new UpsControlError(`Command ${command} cuts power and requires confirmation.`, 400);
  }
  await executeUpsCommand(command);
  return { command };
}
