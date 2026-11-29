/**
 * UPS connection settings: where the dashboard's NUT client connects.
 *
 * Two modes:
 * - `local`   — the upsd on this machine (today's behaviour); the effective
 *               host/port/UPS/credentials come from the environment
 *               (NUT_HOST / NUT_PORT / NUT_UPS / NUT_USER / NUT_PASSWORD).
 * - `network` — any upsd reachable over the network (LAN, VPN, Tailscale);
 *               host/port/UPS/credentials are the ones saved here.
 *
 * Saved settings live in `data/ups-connection.enc`, encrypted with
 * AES-256-GCM under a server-local key — the same pattern the Google
 * Calendar module uses for its OAuth secret — so the NUT password is never
 * stored in plain text and never leaves the server: the API only ever
 * reports whether a password is set. When nothing has been saved (or the
 * saved file cannot be decrypted), the environment defaults apply.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { UpsConnectionMode, UpsConnectionUpdate } from '@techshan/contracts/dashboard';
import { nutConfigFromEnv, type NutConfig } from './nut-client.js';

export type UpsConnectionSettings = {
  mode: UpsConnectionMode;
  host: string;
  port: number;
  upsName: string;
  username: string | null;
  password: string | null;
};

/** Validation failure for connection settings (→ HTTP 400 in the routes). */
export class ConnectionValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'ConnectionValidationError';
  }
}

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');
const masterKeyFile = path.join(dataDirectory, 'ups-connection.key');
const connectionFile = path.join(dataDirectory, 'ups-connection.enc');

/* ------------------------------- defaults --------------------------------- */

/** The factory defaults: local mode, everything taken from the environment. */
export function connectionSettingsFromEnv(env: NodeJS.ProcessEnv = process.env): UpsConnectionSettings {
  const config = nutConfigFromEnv(env);
  return {
    mode: 'local',
    host: config.host,
    port: config.port,
    upsName: config.ups,
    username: config.username,
    password: config.password,
  };
}

/** Turn settings into the concrete NUT client config. Pure. */
export function resolveNutConfig(settings: UpsConnectionSettings, env: NodeJS.ProcessEnv = process.env): NutConfig {
  if (settings.mode === 'local') return nutConfigFromEnv(env);
  return {
    host: settings.host,
    port: settings.port,
    ups: settings.upsName,
    username: settings.username,
    password: settings.password,
  };
}

/* ------------------------------ validation -------------------------------- */

/**
 * Validate a connection update against the current settings and return the
 * normalized settings to persist. Pure. An omitted/empty password keeps the
 * stored one (the API never sends the stored password back, so the form
 * cannot resubmit it). Throws ConnectionValidationError on bad input.
 */
export function validateConnectionUpdate(
  update: UpsConnectionUpdate,
  current: UpsConnectionSettings,
  env: NodeJS.ProcessEnv = process.env,
): UpsConnectionSettings {
  const mode = update.mode;
  const port = update.port;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConnectionValidationError('Port must be a whole number between 1 and 65535.');
  }
  const upsName = (update.upsName ?? '').trim();
  if (!upsName) throw new ConnectionValidationError('UPS name is required.');
  const host = (update.host ?? '').trim();
  const username = (update.username ?? '').trim();
  if (mode === 'network') {
    if (!host) throw new ConnectionValidationError('A host is required for a network connection.');
    if (!username) throw new ConnectionValidationError('A username is required for a network connection.');
  }
  const password = update.password ? update.password : current.password;
  const envDefaults = connectionSettingsFromEnv(env);
  return {
    mode,
    host: host || envDefaults.host,
    port,
    upsName,
    username: username || (mode === 'local' ? envDefaults.username : null),
    password,
  };
}

/* ------------------------------ persistence ------------------------------- */

const storedConnectionSchema = z.object({
  mode: z.enum(['local', 'network']),
  host: z.string(),
  port: z.number().int().min(1).max(65535),
  upsName: z.string(),
  username: z.string().nullable(),
  password: z.string().nullable(),
});

let masterKeyPromise: Promise<Buffer> | null = null;
let settingsCache: UpsConnectionSettings | undefined;

async function getMasterKey(): Promise<Buffer> {
  if (!masterKeyPromise) {
    masterKeyPromise = (async () => {
      await mkdir(dataDirectory, { recursive: true });
      try {
        const storedKey = await readFile(masterKeyFile);
        if (storedKey.length !== 32) throw new Error('The local UPS connection encryption key is invalid.');
        return storedKey;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        const newKey = randomBytes(32);
        try {
          await writeFile(masterKeyFile, newKey, { flag: 'wx', mode: 0o600 });
          return newKey;
        } catch (writeError) {
          if ((writeError as NodeJS.ErrnoException).code !== 'EEXIST') throw writeError;
          return readFile(masterKeyFile);
        }
      }
    })();
  }
  return masterKeyPromise;
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(dataDirectory, { recursive: true });
  const temporaryFile = `${file}.${process.pid}.tmp`;
  await writeFile(temporaryFile, JSON.stringify(value, null, 2), 'utf8');
  await rename(temporaryFile, file);
}

async function readEncryptedConnection(): Promise<UpsConnectionSettings | null> {
  try {
    const stored = JSON.parse(await readFile(connectionFile, 'utf8')) as { iv: string; tag: string; data: string };
    const decipher = createDecipheriv('aes-256-gcm', await getMasterKey(), Buffer.from(stored.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(stored.tag, 'base64'));
    const plain = Buffer.concat([decipher.update(Buffer.from(stored.data, 'base64')), decipher.final()]).toString('utf8');
    return storedConnectionSchema.parse(JSON.parse(plain));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    // Damaged or undecryptable storage must not take the dashboard down:
    // fall back to the environment defaults; saving new settings
    // overwrites the file.
    return null;
  }
}

async function writeEncryptedConnection(settings: UpsConnectionSettings): Promise<void> {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await getMasterKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(settings), 'utf8'), cipher.final()]);
  await writeJson(connectionFile, {
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: encrypted.toString('base64'),
  });
}

/** Load the saved connection settings, or the environment defaults. */
export async function loadConnectionSettings(): Promise<UpsConnectionSettings> {
  if (settingsCache) return settingsCache;
  settingsCache = (await readEncryptedConnection()) ?? connectionSettingsFromEnv();
  return settingsCache;
}

/** Persist connection settings (encrypted) and update the in-memory copy. */
export async function saveConnectionSettings(settings: UpsConnectionSettings): Promise<UpsConnectionSettings> {
  await writeEncryptedConnection(settings);
  settingsCache = settings;
  return settings;
}
