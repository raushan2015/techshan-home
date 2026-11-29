/**
 * Server monitoring service: samples the host every 5 seconds and keeps
 * the latest snapshot plus a rolling ~30-minute history in memory.
 *
 * What the numbers describe (see procfs.ts): CPU, memory, load and
 * uptime are the HOST's — the kernel does not namespace them for
 * containers. The network counters and the process list come from this
 * container's own namespaces, and the snapshot says so via
 * `network.interface` and `processScope` so the UI can label them
 * honestly ("App processes", not "Processes").
 */
import { existsSync } from 'node:fs';
import { readFile, readdir, statfs } from 'node:fs/promises';
import type {
  SystemDisk,
  SystemHistoryPoint,
  SystemProcess,
  SystemStats,
  SystemStatsResponse,
} from '@techshan/contracts/dashboard';
import {
  counterRate,
  cpuPercentBetween,
  parseDefaultRouteInterface,
  parseLoadAverage,
  parseMeminfo,
  parseNetDev,
  parseProcessStat,
  parseProcStatCpu,
  parseProcStatPerCore,
  parseUptime,
  pickNetworkInterface,
  processCpuPercent,
  type CpuTimes,
  type NetDevCounters,
} from './procfs.js';

export const SYSTEM_SAMPLE_INTERVAL_MS = 5_000;
/** ~30 minutes of history at the 5 s sampling cadence. */
export const SYSTEM_HISTORY_LIMIT = 360;
/** Candidate mounts for the disk tiles; ones that do not exist are skipped. */
const DISK_MOUNTS = ['/', '/app/data', '/DATA/sdcard'];
/** Linux page size on every platform this runs on (x86_64 / arm64). */
const PAGE_SIZE_BYTES = 4096;
const TOP_PROCESS_COUNT = 8;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** The process-list scope label, from whether we run in a container. Pure. */
export function scopeForEnvironment(inContainer: boolean): SystemStats['processScope'] {
  return inContainer ? 'container' : 'host';
}

async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

async function sampleDisks(): Promise<SystemDisk[]> {
  const disks: SystemDisk[] = [];
  const seenFilesystems = new Set<string>();
  for (const mount of DISK_MOUNTS) {
    try {
      const stats = await statfs(mount);
      const totalBytes = stats.blocks * stats.bsize;
      const freeBytes = stats.bfree * stats.bsize;
      if (totalBytes <= 0) continue;
      // / and /app/data are the same filesystem in the container (the
      // data volume lives on the host root disk) — report it once.
      const fingerprint = `${stats.blocks}:${stats.bfree}`;
      if (seenFilesystems.has(fingerprint)) continue;
      seenFilesystems.add(fingerprint);
      const usedBytes = totalBytes - freeBytes;
      disks.push({ mount, totalBytes, usedBytes, percent: round1((usedBytes / totalBytes) * 100) });
    } catch {
      // Mount not visible from here (e.g. the SD card inside the
      // container) — skip it rather than inventing numbers.
    }
  }
  return disks;
}

type ProcessSample = { at: number; jiffiesByIncarnation: Map<string, number> };

async function sampleProcesses(prev: ProcessSample | null, now: number): Promise<{ processes: SystemProcess[]; sample: ProcessSample }> {
  const entries = await readdir('/proc').catch(() => [] as string[]);
  const pidDirs = entries.filter((entry) => /^\d+$/.test(entry));
  const jiffiesByIncarnation = new Map<string, number>();
  const processes: SystemProcess[] = [];
  const elapsedSeconds = prev ? (now - prev.at) / 1000 : 0;
  await Promise.all(
    pidDirs.map(async (dir) => {
      const content = await readText(`/proc/${dir}/stat`);
      if (!content) return;
      const stat = parseProcessStat(content);
      if (!stat) return;
      const key = `${stat.pid}:${stat.startTicks}`;
      jiffiesByIncarnation.set(key, stat.jiffies);
      const prevJiffies = prev?.jiffiesByIncarnation.get(key);
      processes.push({
        pid: stat.pid,
        name: stat.name,
        cpuPercent: prevJiffies === undefined ? null : processCpuPercent(prevJiffies, stat.jiffies, elapsedSeconds),
        memoryBytes: stat.rssPages * PAGE_SIZE_BYTES,
      });
    }),
  );
  processes.sort((a, b) => {
    const cpuDelta = (b.cpuPercent ?? -1) - (a.cpuPercent ?? -1);
    return cpuDelta !== 0 ? cpuDelta : b.memoryBytes - a.memoryBytes;
  });
  return { processes: processes.slice(0, TOP_PROCESS_COUNT), sample: { at: now, jiffiesByIncarnation } };
}

/* ------------------------------- sampling --------------------------------- */

let currentStats: SystemStats | null = null;
let history: SystemHistoryPoint[] = [];
let prevCpu: CpuTimes | null = null;
let prevPerCore: CpuTimes[] | null = null;
let prevNet: { counters: NetDevCounters; at: number } | null = null;
let prevProcesses: ProcessSample | null = null;
let sampleTimer: ReturnType<typeof setInterval> | null = null;
let sampling = false;

export async function sampleSystemOnce(onError: (error: unknown) => void = () => {}): Promise<SystemStats | null> {
  if (sampling) return currentStats;
  sampling = true;
  try {
    const now = Date.now();
    const [statContent, meminfoContent, loadavgContent, uptimeContent, netDevContent, routeContent] = await Promise.all([
      readText('/proc/stat'),
      readText('/proc/meminfo'),
      readText('/proc/loadavg'),
      readText('/proc/uptime'),
      readText('/proc/net/dev'),
      readText('/proc/net/route'),
    ]);

    const cpu = statContent ? parseProcStatCpu(statContent) : null;
    const cpuPercent = cpu && prevCpu ? cpuPercentBetween(prevCpu, cpu) : null;
    if (cpu) prevCpu = cpu;

    const perCore = statContent ? parseProcStatPerCore(statContent) : [];
    const perCoreCpuPercent = perCore.map((times, index) => {
      const prev = prevPerCore?.[index];
      return prev ? cpuPercentBetween(prev, times) : null;
    });
    if (perCore.length) prevPerCore = perCore;

    const meminfo = meminfoContent ? parseMeminfo(meminfoContent) : null;
    const memory = meminfo
      ? {
          totalBytes: meminfo.totalBytes,
          usedBytes: meminfo.totalBytes - meminfo.availableBytes,
          availableBytes: meminfo.availableBytes,
          percent: round1(((meminfo.totalBytes - meminfo.availableBytes) / meminfo.totalBytes) * 100),
        }
      : { totalBytes: 0, usedBytes: 0, availableBytes: 0, percent: 0 };

    const interfaces = netDevContent ? parseNetDev(netDevContent) : [];
    const picked = pickNetworkInterface(interfaces, routeContent ? parseDefaultRouteInterface(routeContent) : null);
    let rxBytesPerSec: number | null = null;
    let txBytesPerSec: number | null = null;
    if (picked) {
      if (prevNet && prevNet.counters.name === picked.name) {
        const elapsed = (now - prevNet.at) / 1000;
        rxBytesPerSec = counterRate(prevNet.counters.rxBytes, picked.rxBytes, elapsed);
        txBytesPerSec = counterRate(prevNet.counters.txBytes, picked.txBytes, elapsed);
      }
      prevNet = { counters: picked, at: now };
    }

    const { processes, sample } = await sampleProcesses(prevProcesses, now);
    prevProcesses = sample;

    const stats: SystemStats = {
      sampledAt: new Date(now).toISOString(),
      cpuPercent,
      coreCount: perCore.length,
      perCoreCpuPercent,
      loadAverage: loadavgContent ? parseLoadAverage(loadavgContent) : [0, 0, 0],
      memory,
      uptimeSeconds: uptimeContent ? Math.floor(parseUptime(uptimeContent)) : 0,
      disks: await sampleDisks(),
      network: { interface: picked?.name ?? '—', rxBytesPerSec, txBytesPerSec },
      processScope: scopeForEnvironment(existsSync('/.dockerenv')),
      processes,
    };
    currentStats = stats;
    history = [
      ...history,
      {
        time: stats.sampledAt,
        cpuPercent: stats.cpuPercent,
        memoryPercent: stats.memory.percent,
        rxBytesPerSec: stats.network.rxBytesPerSec,
        txBytesPerSec: stats.network.txBytesPerSec,
      },
    ].slice(-SYSTEM_HISTORY_LIMIT);
    return stats;
  } catch (error) {
    onError(error);
    return currentStats;
  } finally {
    sampling = false;
  }
}

export async function getSystemStatsResponse(): Promise<SystemStatsResponse> {
  if (!currentStats) await sampleSystemOnce();
  return { current: currentStats, history };
}

export function startSystemSamplingLoop(onError: (error: unknown) => void = () => {}): void {
  if (sampleTimer) return;
  void sampleSystemOnce(onError);
  sampleTimer = setInterval(() => { void sampleSystemOnce(onError); }, SYSTEM_SAMPLE_INTERVAL_MS);
}

export function stopSystemSamplingLoop(): void {
  if (sampleTimer) clearInterval(sampleTimer);
  sampleTimer = null;
}
