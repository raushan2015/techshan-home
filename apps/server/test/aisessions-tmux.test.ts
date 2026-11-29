import { describe, expect, it } from 'vitest';
import {
  buildAiSessions,
  cleanPaneTail,
  parseTmuxPanes,
  parseTmuxSessions,
} from '../src/modules/aisessions/tmux';

/**
 * Fixtures in the exact separator-joined formats the server requests
 * from `tmux list-sessions` / `list-panes -a` (see tmux.ts).
 */
const SESSIONS_OUTPUT = ['muse|~|1|~|2|~|1764460800', 'ups|~|0|~|1|~|1764457200', ''].join('\n');

const PANES_OUTPUT = [
  'muse|~|0|~|0|~|bash|~|zsh|~|1',
  'muse|~|1|~|0|~|build|~|node|~|0',
  'ups|~|0|~|0|~|agy|~|agy|~|1',
  '',
].join('\n');

describe('parseTmuxSessions', () => {
  it('parses name, attached flag, window count and activity time', () => {
    const sessions = parseTmuxSessions(SESSIONS_OUTPUT);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toEqual({
      name: 'muse',
      attached: true,
      windowCount: 2,
      lastActivityAt: new Date(1764460800 * 1000).toISOString(),
    });
    expect(sessions[1].attached).toBe(false);
  });

  it('ignores blank and malformed lines', () => {
    expect(parseTmuxSessions('\n\n')).toEqual([]);
    expect(parseTmuxSessions('|~|1|~|2|~|3')).toEqual([]);
  });
});

describe('parseTmuxPanes', () => {
  it('groups panes by session with window/pane indexes and commands', () => {
    const panes = parseTmuxPanes(PANES_OUTPUT);
    expect(panes.get('muse')).toEqual([
      { windowIndex: 0, paneIndex: 0, windowName: 'bash', command: 'zsh', active: true },
      { windowIndex: 1, paneIndex: 0, windowName: 'build', command: 'node', active: false },
    ]);
    expect(panes.get('ups')).toEqual([
      { windowIndex: 0, paneIndex: 0, windowName: 'agy', command: 'agy', active: true },
    ]);
  });
});

describe('buildAiSessions', () => {
  it('merges listings, attaches panes and sorts by name', () => {
    const result = buildAiSessions(SESSIONS_OUTPUT, PANES_OUTPUT, new Date('2026-11-29T00:00:00Z'));
    expect(result.state).toBe('ready');
    expect(result.updatedAt).toBe('2026-11-29T00:00:00.000Z');
    expect(result.sessions.map((session) => session.name)).toEqual(['muse', 'ups']);
    expect(result.sessions[1].panes[0].command).toBe('agy');
  });

  it('handles a server with no panes listed for a session', () => {
    const result = buildAiSessions('solo|~|0|~|1|~|1764460800', '');
    expect(result.sessions[0].panes).toEqual([]);
  });
});

describe('cleanPaneTail', () => {
  it('strips ANSI escape sequences', () => {
    const esc = String.fromCharCode(27);
    const raw = `${esc}[32mOK${esc}[0m done\n${esc}[1;31mError:${esc}[0m nope`;
    expect(cleanPaneTail(raw)).toEqual(['OK done', 'Error: nope']);
  });

  it('drops trailing blank lines and caps the line count', () => {
    const raw = Array.from({ length: 40 }, (_, index) => `line ${index}`).join('\n') + '\n\n\n';
    const lines = cleanPaneTail(raw);
    expect(lines).toHaveLength(30);
    expect(lines[0]).toBe('line 10');
    expect(lines[29]).toBe('line 39');
  });
});
