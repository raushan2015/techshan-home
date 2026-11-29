/**
 * Read-only view of the host's tmux server, used by the AI sessions
 * widget: which sessions exist (the household's Antigravity CLI runs
 * in one, Muse's own work in another), what each pane is running,
 * and a short tail of a pane's output.
 *
 * The app container cannot see the host's tmux by default: compose
 * bind-mounts the host socket directory (/tmp/tmux-0) at /host/tmux-0
 * and TMUX_SOCKET points at the socket file. One wrinkle: tmux
 * refuses clients whose uid differs from the socket owner's ("access
 * not allowed") — the host server runs as root, the app as `node` —
 * so the deployed image carries a sudoers rule letting `node` run
 * only /usr/bin/tmux as root, and compose sets TMUX_SUDO=1 to use it.
 * (The container already holds host-root equivalence through the
 * Docker socket, so this adds no new privilege class.) Every call is
 * a short `tmux -S <socket>` invocation with a hard timeout; any
 * failure (socket missing, tmux absent, no server running) maps to
 * the contracts' `unavailable` state instead of an error.
 *
 * Deliberately no quota data: there is no honest local source for
 * Claude/Codex/Antigravity quotas, so the widget shows live sessions
 * only and never invents numbers.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AiPane, AiSession, AiSessions, AiPaneTail } from '@techshan/contracts/dashboard';

const execFileAsync = promisify(execFile);

const TMUX_TIMEOUT_MS = 3000;
const TAIL_LINES = 30;

export function tmuxSocketPath(env: NodeJS.ProcessEnv = process.env): string {
  return env.TMUX_SOCKET || '/host/tmux-0/default';
}

/**
 * Field separator for the tmux formats below. A literal TAB cannot be
 * used: tmux sanitises control characters in format output to `_`,
 * which mangles the fields together (learned live — a session named
 * `muse` came back as one fused string). A printable, vanishingly
 * unlikely sequence is used instead.
 */
const FIELD_SEP = '|~|';
const SESSION_FORMAT = ['#{session_name}', '#{session_attached}', '#{session_windows}', '#{session_activity}'].join(
  FIELD_SEP,
);
const PANE_FORMAT = [
  '#{session_name}',
  '#{window_index}',
  '#{pane_index}',
  '#{window_name}',
  '#{pane_current_command}',
  '#{pane_active}',
].join(FIELD_SEP);

async function runTmux(args: string[]): Promise<string> {
  const viaSudo = process.env.TMUX_SUDO === '1' || process.env.TMUX_SUDO === 'true';
  const command = viaSudo ? 'sudo' : 'tmux';
  const argv = viaSudo
    ? ['-n', '/usr/bin/tmux', '-S', tmuxSocketPath(), ...args]
    : ['-S', tmuxSocketPath(), ...args];
  const { stdout } = await execFileAsync(command, argv, {
    timeout: TMUX_TIMEOUT_MS,
    maxBuffer: 512 * 1024,
  });
  return stdout;
}

/** Parse `list-sessions` output (FIELD_SEP-separated, see SESSION_FORMAT). Pure. */
export function parseTmuxSessions(output: string): Omit<AiSession, 'panes'>[] {
  const sessions: Omit<AiSession, 'panes'>[] = [];
  for (const line of output.split('\n')) {
    if (!line.trim()) continue;
    const [name, attached, windows, activity] = line.split(FIELD_SEP);
    if (!name) continue;
    const activitySeconds = Number(activity);
    sessions.push({
      name,
      attached: attached === '1',
      windowCount: Number(windows) || 0,
      lastActivityAt:
        Number.isFinite(activitySeconds) && activitySeconds > 0
          ? new Date(activitySeconds * 1000).toISOString()
          : null,
    });
  }
  return sessions;
}

/** Parse `list-panes -a` output into panes grouped by session name. Pure. */
export function parseTmuxPanes(output: string): Map<string, AiPane[]> {
  const bySession = new Map<string, AiPane[]>();
  for (const line of output.split('\n')) {
    if (!line.trim()) continue;
    const [session, windowIndex, paneIndex, windowName, command, active] = line.split(FIELD_SEP);
    if (!session) continue;
    const pane: AiPane = {
      windowIndex: Number(windowIndex) || 0,
      paneIndex: Number(paneIndex) || 0,
      windowName: windowName ?? '',
      command: command ?? '',
      active: active === '1',
    };
    const list = bySession.get(session) ?? [];
    list.push(pane);
    bySession.set(session, list);
  }
  return bySession;
}

/** Merge session and pane listings into the contracts shape. Pure. */
export function buildAiSessions(sessionsOutput: string, panesOutput: string, at: Date = new Date()): AiSessions {
  const panes = parseTmuxPanes(panesOutput);
  const sessions = parseTmuxSessions(sessionsOutput).map((session) => ({
    ...session,
    panes: panes.get(session.name) ?? [],
  }));
  sessions.sort((a, b) => a.name.localeCompare(b.name));
  return { state: 'ready', sessions, updatedAt: at.toISOString() };
}

const ANSI_PATTERN = new RegExp(String.fromCharCode(27) + '\\[[0-9;?]*[A-Za-z]|' + String.fromCharCode(27) + '\\][^' + String.fromCharCode(7) + ']*' + String.fromCharCode(7), 'g');

/** Strip ANSI escape sequences and cap a pane tail for display. Pure. */
export function cleanPaneTail(output: string, maxLines: number = TAIL_LINES): string[] {
  const lines = output
    .replace(ANSI_PATTERN, '')
    .split('\n')
    .map((line) => line.slice(0, 500));
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  return lines.slice(-maxLines);
}

export async function getAiSessions(): Promise<AiSessions> {
  try {
    const [sessionsOutput, panesOutput] = await Promise.all([
      runTmux(['list-sessions', '-F', SESSION_FORMAT]),
      runTmux(['list-panes', '-a', '-F', PANE_FORMAT]),
    ]);
    return buildAiSessions(sessionsOutput, panesOutput);
  } catch {
    return { state: 'unavailable', sessions: [], updatedAt: null };
  }
}

export async function getAiPaneTail(
  sessionName: string,
  windowIndex?: number,
  paneIndex?: number,
): Promise<AiPaneTail> {
  const unavailable: AiPaneTail = { state: 'unavailable', session: sessionName, lines: [], updatedAt: null };
  try {
    const listing = await getAiSessions();
    const session = listing.sessions.find((entry) => entry.name === sessionName);
    if (!session || session.panes.length === 0) return unavailable;
    const pane =
      session.panes.find((entry) => entry.windowIndex === windowIndex && entry.paneIndex === paneIndex) ??
      session.panes.find((entry) => entry.active) ??
      session.panes[0];
    const target = `${sessionName}:${pane.windowIndex}.${pane.paneIndex}`;
    const output = await runTmux(['capture-pane', '-t', target, '-p', '-S', `-${TAIL_LINES}`]);
    return {
      state: 'ready',
      session: sessionName,
      lines: cleanPaneTail(output),
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return unavailable;
  }
}
