/**
 * Minimal Network UPS Tools (NUT) TCP client.
 *
 * Speaks just enough of the upsd network protocol
 * (https://networkupstools.org/docs/developer-guide.chunked/ar01s09.html):
 * - `LIST VAR <ups>`    -> variable dump used for live status
 * - `LIST CMD <ups>`    -> supported instant commands
 * - `INSTCMD <ups> <cmd>` (after USERNAME/PASSWORD) -> controls
 * - `SET VAR <ups> <var> <value>` (after USERNAME/PASSWORD) -> device settings
 *
 * Why no command tracking (`SET TRACKING` / `GET TRACKING`)? With this
 * inverter (voltronic-qs over Cypress USB HID) the driver reports
 * FAILED for every tracked command — it cannot confirm execution
 * because the device never ACKs over HID — yet the commands demonstrably
 * do land (the beeper audibly/state-wise toggles, just not on every
 * attempt; the HID write is fire-and-forget and flaky). Tracked results
 * are therefore meaningless here: `instantCommand` treats upsd's OK
 * ("accepted and forwarded to the driver") as success, and callers
 * verify real effect through the polled status (e.g. ups.beeper.status).
 *
 * Note: the `LOGIN` command is deliberately NOT used. LOGIN registers
 * the client as an upsmon instance and changes the server's login
 * count; the dashboard only needs variable reads (anonymous) and
 * instant commands (USERNAME/PASSWORD + `instcmds = ALL` on the user).
 */
import { createConnection, type Socket } from 'node:net';
import type { NutVars } from './types.js';

export type NutConfig = {
  host: string;
  port: number;
  ups: string;
  username: string | null;
  password: string | null;
};

export function nutConfigFromEnv(env: NodeJS.ProcessEnv = process.env): NutConfig {
  return {
    host: env.NUT_HOST ?? '127.0.0.1',
    port: Number(env.NUT_PORT ?? 3493),
    ups: env.NUT_UPS ?? 'inverter',
    username: env.NUT_USER ?? null,
    password: env.NUT_PASSWORD ?? null,
  };
}

export class NutError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null = null) {
    super(message);
    this.name = 'NutError';
    this.code = code;
  }
}

/** Parse the body lines of a `LIST VAR` response into a variable map. Pure. */
export function parseNutVars(lines: string[], ups: string): NutVars {
  const vars: NutVars = {};
  const pattern = new RegExp(`^VAR ${escapeRegExp(ups)} (\\S+) "(.*)"$`);
  for (const line of lines) {
    const match = pattern.exec(line);
    if (match) vars[match[1]] = match[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return vars;
}

/** Parse the body lines of a `LIST CMD` response into command names. Pure. */
export function parseNutCommands(lines: string[], ups: string): string[] {
  const pattern = new RegExp(`^CMD ${escapeRegExp(ups)} (\\S+)$`);
  const commands: string[] = [];
  for (const line of lines) {
    const match = pattern.exec(line);
    if (match) commands.push(match[1]);
  }
  return commands;
}

/** Parse the body lines of a `LIST UPS` response into name/description pairs. Pure. */
export function parseListUps(lines: string[]): Array<{ name: string; description: string }> {
  const pattern = /^UPS (\S+) "(.*)"$/;
  const found: Array<{ name: string; description: string }> = [];
  for (const line of lines) {
    const match = pattern.exec(line);
    if (match) found.push({ name: match[1], description: match[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\') });
  }
  return found;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const REQUEST_TIMEOUT_MS = 8_000;

/** One short-lived connection to upsd with line-based request/response. */
class NutConnection {
  #socket: Socket;
  #buffered: string[] = [];
  #waiters: Array<{ resolve: (line: string) => void; reject: (error: Error) => void }> = [];
  #partial = '';
  #failure: Error | null = null;

  private constructor(socket: Socket, config: NutConfig, timeoutMs: number = REQUEST_TIMEOUT_MS) {
    this.#socket = socket;
    socket.setTimeout(timeoutMs);
    socket.on('data', (chunk) => {
      this.#partial += chunk.toString('utf8');
      let index = this.#partial.indexOf('\n');
      while (index >= 0) {
        const line = this.#partial.slice(0, index).replace(/\r$/, '');
        this.#partial = this.#partial.slice(index + 1);
        const waiter = this.#waiters.shift();
        if (waiter) waiter.resolve(line);
        else this.#buffered.push(line);
        index = this.#partial.indexOf('\n');
      }
    });
    const fail = (error: Error) => {
      if (this.#failure) return;
      this.#failure = error;
      while (this.#waiters.length) this.#waiters.shift()!.reject(error);
    };
    socket.on('timeout', () => {
      fail(new NutError(`upsd at ${config.host}:${config.port} did not answer in time.`));
      socket.destroy();
    });
    socket.on('error', (error) => fail(new NutError(`Cannot reach upsd at ${config.host}:${config.port}: ${error.message}`)));
    socket.on('close', () => fail(new NutError('upsd closed the connection unexpectedly.')));
  }

  static async connect(config: NutConfig, timeoutMs: number = REQUEST_TIMEOUT_MS): Promise<NutConnection> {
    const socket = createConnection({ host: config.host, port: config.port });
    socket.setTimeout(timeoutMs);
    await new Promise<void>((resolve, reject) => {
      const onTimeout = () => {
        socket.destroy();
        reject(new NutError(`upsd at ${config.host}:${config.port} did not answer in time.`));
      };
      socket.once('timeout', onTimeout);
      socket.once('connect', () => { socket.removeListener('timeout', onTimeout); resolve(); });
      socket.once('error', (error) => reject(new NutError(`Cannot reach upsd at ${config.host}:${config.port}: ${error.message}`)));
    });
    return new NutConnection(socket, config, timeoutMs);
  }

  #readLine(): Promise<string> {
    if (this.#buffered.length) return Promise.resolve(this.#buffered.shift()!);
    if (this.#failure) return Promise.reject(this.#failure);
    return new Promise((resolve, reject) => this.#waiters.push({ resolve, reject }));
  }

  /** Send one command; resolves with its response lines (LIST bodies included). */
  async send(command: string, list = false): Promise<string[]> {
    this.#socket.write(`${command}\n`);
    const first = await this.#readLine();
    if (first.startsWith('ERR')) {
      const code = first.slice(4).trim().split(/\s+/)[0] ?? null;
      throw new NutError(`upsd rejected "${command.split(' ')[0]}" (${first}).`, code);
    }
    if (!list) return [first];
    const lines = [first];
    for (;;) {
      const line = await this.#readLine();
      if (line.startsWith('END LIST')) break;
      if (line.startsWith('ERR')) throw new NutError(`upsd list failed (${line}).`);
      lines.push(line);
    }
    return lines;
  }

  close(): void {
    try {
      this.#socket.write('LOGOUT\n');
    } catch { /* already closing */ }
    this.#socket.destroy();
  }
}

/** Fetch all variables for the configured UPS. */
export async function listVars(config: NutConfig = nutConfigFromEnv()): Promise<NutVars> {
  const connection = await NutConnection.connect(config);
  try {
    const lines = await connection.send(`LIST VAR ${config.ups}`, true);
    return parseNutVars(lines, config.ups);
  } finally {
    connection.close();
  }
}

/** Fetch the instant commands the driver supports for this UPS. */
export async function listCommands(config: NutConfig = nutConfigFromEnv()): Promise<string[]> {
  const connection = await NutConnection.connect(config);
  try {
    const lines = await connection.send(`LIST CMD ${config.ups}`, true);
    return parseNutCommands(lines, config.ups);
  } finally {
    connection.close();
  }
}

/**
 * Issue an instant command (beeper.toggle, load.on, ...). Success means
 * upsd accepted the command and forwarded it to the driver — see the
 * tracking note at the top of this file for why the driver's own
 * result is not consulted. Requires the upsd user to have `instcmds`
 * permission; credentials come from the environment.
 */
export async function instantCommand(command: string, config: NutConfig = nutConfigFromEnv()): Promise<void> {
  if (!config.username || !config.password) {
    throw new NutError('NUT credentials are not configured, so controls are disabled. Add them under Settings \u2192 UPS Connection.');
  }
  const connection = await NutConnection.connect(config);
  try {
    await connection.send(`USERNAME ${config.username}`);
    await connection.send(`PASSWORD ${config.password}`);
    await connection.send(`INSTCMD ${config.ups} ${command}`);
  } finally {
    connection.close();
  }
}

/** Quote a value for the NUT protocol (values with spaces need quotes). */
export function quoteNutValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Set one writable variable on the UPS (`SET VAR`), e.g. ups.delay.start.
 * Success means upsd answered OK; callers that need certainty re-read the
 * variable afterwards (see device-settings.ts). Requires the upsd user to
 * hold `actions = SET` permission; credentials come from the environment.
 * Which variables may be set is the caller's decision — this client only
 * speaks the protocol.
 */
export async function setVariable(name: string, value: string, config: NutConfig = nutConfigFromEnv()): Promise<void> {
  if (!config.username || !config.password) {
    throw new NutError('NUT credentials are not configured, so device settings are read-only. Add them under Settings \u2192 UPS Connection.');
  }
  const connection = await NutConnection.connect(config);
  try {
    await connection.send(`USERNAME ${config.username}`);
    await connection.send(`PASSWORD ${config.password}`);
    const [response] = await connection.send(`SET VAR ${config.ups} ${name} ${quoteNutValue(value)}`);
    if (!response.startsWith('OK')) {
      throw new NutError(`upsd did not confirm setting ${name} (answered "${response}").`);
    }
  } finally {
    connection.close();
  }
}

/** List the UPS names a upsd instance serves (`LIST UPS`, anonymous). */
export async function listUps(config: NutConfig, timeoutMs: number = REQUEST_TIMEOUT_MS): Promise<Array<{ name: string; description: string }>> {
  const connection = await NutConnection.connect(config, timeoutMs);
  try {
    const lines = await connection.send('LIST UPS', true);
    return parseListUps(lines);
  } finally {
    connection.close();
  }
}

/**
 * Fetch all variables, authenticating first when credentials are present.
 * Used by connection probes: a wrong password makes upsd answer ERR at the
 * PASSWORD step, so a successful read also proves the credentials work.
 * (Plain `listVars` stays anonymous, which is all the poll loop needs.)
 */
export async function listVarsAuthenticated(config: NutConfig, timeoutMs: number = REQUEST_TIMEOUT_MS): Promise<NutVars> {
  const connection = await NutConnection.connect(config, timeoutMs);
  try {
    if (config.username && config.password) {
      await connection.send(`USERNAME ${config.username}`);
      await connection.send(`PASSWORD ${config.password}`);
    }
    const lines = await connection.send(`LIST VAR ${config.ups}`, true);
    return parseNutVars(lines, config.ups);
  } finally {
    connection.close();
  }
}
