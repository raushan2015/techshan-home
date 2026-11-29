/**
 * Command verification for UPS controls.
 *
 * This inverter accepts instant commands silently over USB HID: upsd
 * forwards them, the driver even logs FAILED (a 1 s reply timeout in
 * nutdrv_qx — see /root/inverter-findings.md §3), yet the command usually
 * landed. The only trustworthy confirmation is a later status change, so
 * after ControlsCard sends a command it registers it here; this store
 * watches each refreshed status until the command's proof appears, or a
 * timeout passes and the outcome is reported as unconfirmed — never as a
 * fake success.
 */
import type { UpsStatus } from '@techshan/contracts/dashboard';
import type { UpsCommand } from '../../services/ups-api';

/** Beeper state only refreshes on the driver's full poll (30 s today). */
export const COMMAND_VERIFY_TIMEOUT_MS = 40_000;
/** How long a confirmed result stays on screen before it fades. */
const CONFIRMED_LINGER_MS = 8_000;

export type CommandVerificationPhase = 'confirming' | 'confirmed' | 'unconfirmed';

export type CommandVerification = {
  command: UpsCommand;
  phase: CommandVerificationPhase;
  message: string;
};

/** Proof that `command` took effect, judged from a status snapshot. Pure. */
export function commandProof(command: UpsCommand, before: UpsStatus | null, status: UpsStatus): boolean {
  switch (command) {
    case 'beeper.toggle':
      // Proof is the beeper state flipping versus before the command.
      return (
        before !== null &&
        status.beeperStatus !== null &&
        before.beeperStatus !== null &&
        status.beeperStatus !== before.beeperStatus
      );
    case 'test.battery.start.quick':
      return status.flags.testInProgress;
    case 'shutdown.return':
    case 'shutdown.stayoff':
      return status.flags.shutdownPending;
    case 'shutdown.stop':
    case 'load.on':
      // Desired end state: no shutdown pending and the output is live.
      return !status.flags.shutdownPending && status.outputVoltage !== null && status.outputVoltage > 100;
    case 'load.off':
      return status.outputVoltage !== null && status.outputVoltage < 20;
  }
}

const TIMEOUT_MESSAGES: Partial<Record<UpsCommand, string>> = {
  'beeper.toggle':
    'No confirmation seen yet — the beeper state has not flipped in the status. The command may still land on a later driver poll.',
  'test.battery.start.quick':
    'No confirmation seen — the UPS may have ignored the test (it often does while running on battery).',
  'shutdown.return': 'No confirmation seen — shutdown-pending (FSD) never appeared in the status.',
  'shutdown.stayoff': 'No confirmation seen — shutdown-pending (FSD) never appeared in the status.',
};

const CONFIRMED_MESSAGES: Partial<Record<UpsCommand, string>> = {
  'beeper.toggle': 'Beeper state flipped in the UPS status.',
  'test.battery.start.quick': 'Battery test is running (CAL in the UPS status).',
  'shutdown.return': 'Shutdown pending (FSD) is set on the UPS.',
  'shutdown.stayoff': 'Shutdown pending (FSD) is set on the UPS.',
  'shutdown.stop': 'No shutdown is pending and the output is live.',
  'load.on': 'Output is live and no shutdown is pending.',
  'load.off': 'Output voltage dropped to ~0 V.',
};

class CommandVerificationStore {
  current = $state<CommandVerification | null>(null);

  #command: UpsCommand | null = null;
  #before: UpsStatus | null = null;
  #startedAt = 0;
  #confirmedAt = 0;

  /** Register a just-sent command and start watching for its proof. */
  begin(command: UpsCommand, before: UpsStatus | null): void {
    this.#command = command;
    this.#before = before;
    this.#startedAt = Date.now();
    this.#confirmedAt = 0;
    this.current = {
      command,
      phase: 'confirming',
      message: 'Command sent — confirming… the UPS answers silently, so this watches the live status for proof.',
    };
  }

  /** Feed every refreshed status here; drives confirming → confirmed/unconfirmed. */
  observe(status: UpsStatus | null): void {
    if (!this.current || !this.#command || !status) return;
    const now = Date.now();
    if (this.current.phase === 'confirming') {
      if (commandProof(this.#command, this.#before, status)) {
        this.#confirmedAt = now;
        this.current = {
          command: this.#command,
          phase: 'confirmed',
          message: `Confirmed: ${CONFIRMED_MESSAGES[this.#command] ?? 'The UPS status shows the change.'}`,
        };
      } else if (now - this.#startedAt >= COMMAND_VERIFY_TIMEOUT_MS) {
        this.current = {
          command: this.#command,
          phase: 'unconfirmed',
          message:
            TIMEOUT_MESSAGES[this.#command] ??
            'No confirmation seen — the UPS accepts commands silently, so check the current state above.',
        };
      }
    } else if (this.current.phase === 'confirmed' && now - this.#confirmedAt >= CONFIRMED_LINGER_MS) {
      this.dismiss();
    }
  }

  dismiss(): void {
    this.current = null;
    this.#command = null;
    this.#before = null;
  }
}

export const commandVerification = new CommandVerificationStore();
