import { describe, expect, it } from 'vitest';
import {
  disksFromSamples,
  statfsWithTimeout,
  type DiskCandidate,
  type DiskFsStats,
} from '../src/modules/system/disks';

function candidate(path: string, mount: string, label: string): DiskCandidate {
  return { path, mount, label };
}

function stats(partial: Partial<DiskFsStats>): DiskFsStats {
  return { type: 1, bsize: 4096, blocks: 1000, bfree: 250, files: 10_000, ...partial };
}

describe('disksFromSamples', () => {
  it('reports each drive with its label, host mount and usage math', () => {
    const disks = disksFromSamples([
      { candidate: candidate('/', '/', '/'), stats: stats({}) },
      {
        candidate: candidate('/host/sdcard', '/DATA/sdcard', 'SD card'),
        stats: stats({ type: 2, blocks: 2000, bfree: 500 }),
      },
    ]);
    expect(disks).toEqual([
      { mount: '/', label: '/', totalBytes: 1000 * 4096, usedBytes: 750 * 4096, percent: 75 },
      {
        mount: '/DATA/sdcard',
        label: 'SD card',
        totalBytes: 2000 * 4096,
        usedBytes: 1500 * 4096,
        percent: 75,
      },
    ]);
  });

  it('skips drives that could not be read (missing card, FUSE down)', () => {
    const disks = disksFromSamples([
      { candidate: candidate('/', '/', '/'), stats: stats({}) },
      { candidate: candidate('/host/sdcard', '/DATA/sdcard', 'SD card'), stats: null },
      { candidate: candidate('/host/google-drive', '/DATA/google-drive', 'Google Drive'), stats: null },
    ]);
    expect(disks.map((disk) => disk.label)).toEqual(['/']);
  });

  it('skips filesystems with no size', () => {
    const disks = disksFromSamples([
      { candidate: candidate('/host/boot', '/boot', 'Boot'), stats: stats({ blocks: 0, bfree: 0 }) },
    ]);
    expect(disks).toEqual([]);
  });

  it('reports the same filesystem once even when free space moved between samples', () => {
    // / and /app/data are the same filesystem in the container; two
    // statfs calls moments apart can disagree on bfree. Only the first
    // candidate's label may appear.
    const disks = disksFromSamples([
      { candidate: candidate('/', '/', '/'), stats: stats({ bfree: 250 }) },
      { candidate: candidate('/app/data', '/app/data', '/app/data'), stats: stats({ bfree: 240 }) },
    ]);
    expect(disks).toHaveLength(1);
    expect(disks[0]?.label).toBe('/');
  });

  it('collapses the same storage reached as overlay root and as a volume path', () => {
    // Inside the container / is an overlay (one fs-type magic) while
    // /app/data is a volume onto the same disk (another magic), and
    // free blocks jitter between the two calls — still one tile.
    const disks = disksFromSamples([
      { candidate: candidate('/', '/', '/'), stats: stats({ type: 0x794c7630, bfree: 250 }) },
      {
        candidate: candidate('/app/data', '/app/data', '/app/data'),
        stats: stats({ type: 0xef53, bfree: 231 }),
      },
    ]);
    expect(disks).toHaveLength(1);
    expect(disks[0]?.label).toBe('/');
  });

  it('keeps genuinely different filesystems that share a total size apart by inode count', () => {
    const disks = disksFromSamples([
      { candidate: candidate('/', '/', '/'), stats: stats({ files: 10_000 }) },
      { candidate: candidate('/host/boot', '/boot', 'Boot'), stats: stats({ files: 20_000 }) },
    ]);
    expect(disks.map((disk) => disk.label)).toEqual(['/', 'Boot']);
  });
});

describe('statfsWithTimeout', () => {
  it('resolves stats for a readable path', async () => {
    const result = await statfsWithTimeout('/', 5_000);
    expect(result).not.toBeNull();
    expect(result!.blocks).toBeGreaterThan(0);
  });

  it('resolves null for a path that does not exist', async () => {
    await expect(statfsWithTimeout('/no/such/mount', 5_000)).resolves.toBeNull();
  });
});
