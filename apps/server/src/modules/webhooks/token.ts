/**
 * Webhook token: the shared secret that gates the `/api/v1/hooks/*`
 * write endpoints once one is set.
 *
 * Only the SHA-256 hash of the token is stored (in
 * `data/webhooks-settings.json`), so the token itself never sits on
 * disk in plain text and is never returned by the API — the settings
 * endpoint only reports whether a token is set. While no token is set
 * the hook endpoints are open (the Settings card says so plainly).
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');

/** Hash a token for storage/comparison. Pure. */
export function hashWebhookToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Decide whether a request may use the hook endpoints. Pure.
 * No stored hash → open. Otherwise the provided token must match.
 */
export function webhookTokenMatches(provided: string | null, storedHash: string | null): boolean {
  if (storedHash === null) return true;
  if (!provided) return false;
  const providedHash = Buffer.from(hashWebhookToken(provided), 'utf8');
  const expected = Buffer.from(storedHash, 'utf8');
  return providedHash.length === expected.length && timingSafeEqual(providedHash, expected);
}

/** Pull the presented token from the `x-webhook-token` header or `?token=` query. Pure. */
export function extractWebhookToken(
  headers: Record<string, string | string[] | undefined>,
  query: Record<string, unknown>,
): string | null {
  const header = headers['x-webhook-token'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  if (Array.isArray(header) && header[0]?.trim()) return header[0].trim();
  const fromQuery = query['token'];
  if (typeof fromQuery === 'string' && fromQuery.trim()) return fromQuery.trim();
  return null;
}

const webhookSettingsDocSchema = z.object({
  tokenHash: z.string().nullable(),
});

export class WebhookTokenStore {
  private readonly file: string;
  private readonly directory: string;
  private cache: string | null | undefined;

  constructor(directory: string = dataDirectory) {
    this.directory = directory;
    this.file = path.join(directory, 'webhooks-settings.json');
  }

  /** The stored token hash, or null when no token is set. */
  async loadHash(): Promise<string | null> {
    if (this.cache !== undefined) return this.cache;
    try {
      const parsed = webhookSettingsDocSchema.parse(JSON.parse(await readFile(this.file, 'utf8')));
      this.cache = parsed.tokenHash;
    } catch {
      this.cache = null;
    }
    return this.cache;
  }

  /** Set a new token (stored hashed) or clear it with null. */
  async setToken(token: string | null): Promise<void> {
    const tokenHash = token === null ? null : hashWebhookToken(token);
    this.cache = tokenHash;
    await mkdir(this.directory, { recursive: true });
    const temporaryFile = `${this.file}.${process.pid}.tmp`;
    await writeFile(temporaryFile, JSON.stringify({ tokenHash }, null, 2), 'utf8');
    await rename(temporaryFile, this.file);
  }
}

export const webhookTokenStore = new WebhookTokenStore();
