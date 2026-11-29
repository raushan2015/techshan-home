/**
 * Camera frame grabs. One frame at a time (concurrent requests share
 * the in-flight grab), cached for 2 seconds so a wall of dashboard
 * screens refreshing every few seconds costs the camera one fetch.
 *
 * Snapshot sources (http/https still-image endpoints) are fetched
 * directly with the stored URL — credentials and all — and must
 * answer with an image content type. RTSP sources go through ffmpeg
 * (in the app image) for a single TCP-transported frame.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { classifyCameraSource, type StoredCameraSettings } from './settings.js';

const execFileAsync = promisify(execFile);

const GRAB_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 2000;

export interface CameraFrame {
  body: Buffer;
  contentType: string;
}

let cache: { at: number; frame: CameraFrame } | null = null;
let inflight: Promise<CameraFrame> | null = null;

/** True when the buffer starts with the JPEG magic bytes FF D8. Pure. */
export function isJpeg(body: Buffer): boolean {
  return body.length > 2 && body[0] === 0xff && body[1] === 0xd8;
}

async function grabSnapshot(sourceUrl: string): Promise<CameraFrame> {
  const response = await fetch(sourceUrl, {
    signal: AbortSignal.timeout(GRAB_TIMEOUT_MS),
    headers: { 'user-agent': 'techshan-home camera widget' },
    redirect: 'follow',
  });
  if (!response.ok) throw new Error(`Snapshot source answered HTTP ${response.status}`);
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/')) {
    throw new Error(`Snapshot source did not return an image (content-type: ${contentType || 'none'})`);
  }
  const body = Buffer.from(await response.arrayBuffer());
  if (body.length === 0) throw new Error('Snapshot source returned an empty body');
  return { body, contentType };
}

async function grabWithFfmpeg(sourceUrl: string): Promise<CameraFrame> {
  const args = ['-hide_banner', '-loglevel', 'error'];
  if (sourceUrl.toLowerCase().startsWith('rtsp://')) args.push('-rtsp_transport', 'tcp');
  args.push('-i', sourceUrl, '-frames:v', '1', '-f', 'image2', '-q:v', '3', 'pipe:1');
  const { stdout } = await execFileAsync('ffmpeg', args, {
    timeout: GRAB_TIMEOUT_MS,
    maxBuffer: 16 * 1024 * 1024,
    encoding: 'buffer',
  });
  const body = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout as unknown as string);
  if (!isJpeg(body)) throw new Error('ffmpeg did not produce a JPEG frame');
  return { body, contentType: 'image/jpeg' };
}

/** Grab one frame from the configured source (no caching). */
export async function grabCameraFrame(settings: StoredCameraSettings): Promise<CameraFrame> {
  const kind = classifyCameraSource(settings.sourceUrl);
  if (kind === 'snapshot') return grabSnapshot(settings.sourceUrl);
  if (kind === 'rtsp') return grabWithFfmpeg(settings.sourceUrl);
  throw new Error('Unsupported camera source URL');
}

/** Grab a frame, serving the ≤2 s cache and deduplicating concurrent grabs. */
export function getCameraFrame(settings: StoredCameraSettings): Promise<CameraFrame> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return Promise.resolve(cache.frame);
  if (inflight) return inflight;
  inflight = grabCameraFrame(settings)
    .then((frame) => {
      cache = { at: Date.now(), frame };
      return frame;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Drop the cached frame (e.g. after the settings change). */
export function invalidateCameraFrameCache(): void {
  cache = null;
}
