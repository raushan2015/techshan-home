/**
 * Camera settings: one camera (name + source URL) stored as a small
 * JSON document in the app `data/` directory.
 *
 * The source URL usually carries credentials (rtsp://user:pass@host),
 * so — like the UPS password — it is treated as a secret: it stays in
 * the data volume, is used only server-side (frame fetches/grabs), and
 * the API only ever returns a masked summary (scheme + host, path and
 * userinfo hidden) plus a `configured` flag.
 *
 * File: camera-settings.json — StoredCameraSettings (internal shape)
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CameraSettingsView } from '@techshan/contracts/dashboard';

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');

export type CameraSourceKind = 'rtsp' | 'snapshot';

export interface StoredCameraSettings {
  name: string;
  sourceUrl: string;
  updatedAt: string;
}

/**
 * Classify a source URL by how frames are obtained: http(s) URLs are
 * still-image snapshot endpoints fetched directly; rtsp:// (and
 * file://, handy for local test media) go through ffmpeg. Anything
 * else is not a usable camera source. Pure.
 */
export function classifyCameraSource(sourceUrl: string): CameraSourceKind | null {
  const value = sourceUrl.trim().toLowerCase();
  if (value.startsWith('rtsp://') || value.startsWith('file://')) return 'rtsp';
  if (value.startsWith('http://') || value.startsWith('https://')) return 'snapshot';
  return null;
}

/**
 * Masked, display-safe summary of a source URL: scheme + host only.
 * Credentials, ports on the authority are dropped with the userinfo;
 * the port is kept (it identifies the service, not a secret), the
 * path and query never leave the server. Pure.
 */
export function maskCameraSource(sourceUrl: string): string {
  try {
    const url = new URL(sourceUrl);
    if (url.protocol === 'file:') return 'local file';
    const port = url.port ? `:${url.port}` : '';
    return `${url.protocol}//${url.hostname}${port}/…`;
  } catch {
    return 'configured source';
  }
}

/** The public settings view — never includes the raw source URL. Pure. */
export function cameraSettingsView(stored: StoredCameraSettings | null): CameraSettingsView {
  if (!stored) {
    return { configured: false, name: '', sourceKind: null, sourceSummary: null, updatedAt: null };
  }
  return {
    configured: true,
    name: stored.name,
    sourceKind: classifyCameraSource(stored.sourceUrl),
    sourceSummary: maskCameraSource(stored.sourceUrl),
    updatedAt: stored.updatedAt,
  };
}

export class CameraSettingsStore {
  private readonly file: string;
  private readonly directory: string;
  private cache: StoredCameraSettings | null | undefined;

  constructor(directory: string = dataDirectory) {
    this.directory = directory;
    this.file = path.join(directory, 'camera-settings.json');
  }

  async load(): Promise<StoredCameraSettings | null> {
    if (this.cache !== undefined) return this.cache;
    try {
      const raw = await readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredCameraSettings>;
      this.cache =
        typeof parsed.name === 'string' && typeof parsed.sourceUrl === 'string'
          ? { name: parsed.name, sourceUrl: parsed.sourceUrl, updatedAt: String(parsed.updatedAt ?? '') }
          : null;
    } catch {
      this.cache = null;
    }
    return this.cache;
  }

  async save(settings: StoredCameraSettings): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    const temporary = `${this.file}.tmp`;
    await writeFile(temporary, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
    await rename(temporary, this.file);
    this.cache = settings;
  }

  async clear(): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    const temporary = `${this.file}.tmp`;
    await writeFile(temporary, 'null\n', 'utf8');
    await rename(temporary, this.file);
    this.cache = null;
  }
}

export const cameraSettingsStore = new CameraSettingsStore();
