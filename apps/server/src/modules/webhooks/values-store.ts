/**
 * Pushed values: the latest value per key, pushed in through
 * `POST /api/v1/hooks/value` by scripts and other machines, and shown
 * on the Server page as live tiles. Persisted as one small JSON
 * document in the app `data/` directory, capped at MAX_PUSHED_KEYS
 * keys (least recently updated evicted first).
 *
 * File: webhook-values.json — { values: PushedValue[] } (newest first)
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { pushedValueSchema, type PushedValue } from '@techshan/contracts/dashboard';

export const MAX_PUSHED_KEYS = 50;

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');

export type NewPushedValue = {
  key: string;
  value: string | number;
  label?: string | null;
  unit?: string | null;
};

const valuesDocSchema = z.object({
  values: z.array(pushedValueSchema),
});

/**
 * Insert or replace the entry for `entry.key`, keeping the list
 * newest-first and capped at `max` keys. Pure.
 */
export function upsertPushedValue(
  values: PushedValue[],
  entry: PushedValue,
  max: number = MAX_PUSHED_KEYS,
): PushedValue[] {
  const next = [entry, ...values.filter((value) => value.key !== entry.key)];
  return next.slice(0, Math.max(0, max));
}

/** Build a stored value from validated input. Pure. */
export function buildPushedValue(input: NewPushedValue, at: Date = new Date()): PushedValue {
  const label = input.label?.trim();
  const unit = input.unit?.trim();
  return {
    key: input.key.trim(),
    label: label ? label : null,
    value: input.value,
    unit: unit ? unit : null,
    updatedAt: at.toISOString(),
  };
}

export class PushedValuesStore {
  private readonly file: string;
  private readonly directory: string;
  private cache: PushedValue[] | undefined;

  constructor(directory: string = dataDirectory) {
    this.directory = directory;
    this.file = path.join(directory, 'webhook-values.json');
  }

  /** All current values, most recently updated first. */
  async list(): Promise<PushedValue[]> {
    return [...(await this.load())];
  }

  async set(input: NewPushedValue, at: Date = new Date()): Promise<PushedValue> {
    const entry = buildPushedValue(input, at);
    const next = upsertPushedValue(await this.load(), entry);
    await this.save(next);
    return entry;
  }

  private async load(): Promise<PushedValue[]> {
    if (this.cache) return this.cache;
    try {
      const parsed = valuesDocSchema.parse(JSON.parse(await readFile(this.file, 'utf8')));
      this.cache = parsed.values.slice(0, MAX_PUSHED_KEYS);
    } catch {
      this.cache = [];
    }
    return this.cache;
  }

  private async save(values: PushedValue[]): Promise<void> {
    this.cache = values;
    await mkdir(this.directory, { recursive: true });
    const temporaryFile = `${this.file}.${process.pid}.tmp`;
    await writeFile(temporaryFile, JSON.stringify({ values }, null, 2), 'utf8');
    await rename(temporaryFile, this.file);
  }
}

export const pushedValuesStore = new PushedValuesStore();
