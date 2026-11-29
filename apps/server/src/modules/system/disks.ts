/**
 * Disk tiles for the Server page: the host's drives, sampled with statfs.
 *
 * Inside the container the host drives are bind-mounted READ-ONLY under
 * /host (see compose.yaml), so each candidate pairs the container path we
 * stat with the host mount point and the friendly label we report.
 * Candidates that cannot be read (SD card not inserted, rclone not
 * running, ...) are skipped rather than inventing numbers; a host path
 * whose mount is down exposes the underlying root-filesystem directory,
 * which the dedupe in disksFromSamples folds into the root entry instead
 * of showing the same drive twice.
 */
import { statfs } from 'node:fs/promises';
import type { SystemDisk } from '@techshan/contracts/dashboard';

export interface DiskCandidate {
  /** Path inside this container to statfs. */
  path: string;
  /** Host mount point reported in the API. */
  mount: string;
  /** Friendly tile label. */
  label: string;
}

export const DISK_CANDIDATES: DiskCandidate[] = [
  { path: '/', mount: '/', label: '/' },
  // The app data volume: the same filesystem as / in the container (the
  // volume lives on the host root disk) — deduped below; listed so a
  // setup where it is its own filesystem still shows up.
  { path: '/app/data', mount: '/app/data', label: '/app/data' },
  { path: '/host/sdcard', mount: '/DATA/sdcard', label: 'SD card' },
  // rclone FUSE mount (a network drive, hence the honest label); statfs
  // on FUSE can stall when the daemon is wedged — see the timeout below.
  { path: '/host/google-drive', mount: '/DATA/google-drive', label: 'Google Drive' },
  { path: '/host/boot', mount: '/boot', label: 'Boot' },
];

/** The statfs fields the disk tiles need (a subset of fs.StatsFs). */
export interface DiskFsStats {
  type: number;
  bsize: number;
  blocks: number;
  bfree: number;
  files: number;
}

export interface DiskSample {
  candidate: DiskCandidate;
  stats: DiskFsStats | null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Pure: turn statfs samples into disk tiles — skip unreadable or empty
 * filesystems, and report each distinct filesystem once (the first
 * candidate that reaches it wins the label).
 */
export function disksFromSamples(samples: DiskSample[]): SystemDisk[] {
  const disks: SystemDisk[] = [];
  const seenFilesystems = new Set<string>();
  for (const { candidate, stats } of samples) {
    if (!stats) continue;
    const totalBytes = stats.blocks * stats.bsize;
    if (totalBytes <= 0) continue;
    // Identity of the underlying storage (total blocks + total
    // inodes) — NOT free space, and NOT the fs-type magic: the same
    // disk reached via two paths must collapse into one tile, whether
    // that is / (an overlay inside the container, one type magic) and
    // /app/data (a volume onto the same disk, another magic), or a
    // down host mount falling back to the root filesystem. Two statfs
    // calls moments apart can also disagree on free blocks.
    const fingerprint = `${stats.blocks}:${stats.bsize}:${stats.files}`;
    if (seenFilesystems.has(fingerprint)) continue;
    seenFilesystems.add(fingerprint);
    const usedBytes = totalBytes - stats.bfree * stats.bsize;
    disks.push({
      mount: candidate.mount,
      label: candidate.label,
      totalBytes,
      usedBytes,
      percent: round1((usedBytes / totalBytes) * 100),
    });
  }
  return disks;
}

/** How long one statfs may take before the drive is skipped this sample. */
export const DISK_STATFS_TIMEOUT_MS = 2_000;

/**
 * statfs that resolves null on any error, or when it does not answer
 * within `timeoutMs` — a wedged FUSE mount must never stall the whole
 * stats sample behind it.
 */
export async function statfsWithTimeout(
  path: string,
  timeoutMs: number,
): Promise<DiskFsStats | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      statfs(path),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
        timer.unref();
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function sampleDisks(): Promise<SystemDisk[]> {
  const samples: DiskSample[] = [];
  for (const candidate of DISK_CANDIDATES) {
    samples.push({
      candidate,
      stats: await statfsWithTimeout(candidate.path, DISK_STATFS_TIMEOUT_MS),
    });
  }
  return disksFromSamples(samples);
}
