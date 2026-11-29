/**
 * Pure parsers for the Linux /proc files the server monitor samples.
 *
 * Everything here takes file *contents* (never paths) so the parsing can
 * be unit-tested with fixtures. The sampling code in service.ts is the
 * only place that touches the filesystem.
 *
 * Scope note: inside a container, /proc/stat, /proc/meminfo, /proc/loadavg
 * and /proc/uptime describe the HOST (the kernel does not namespace them),
 * while /proc/net/dev and the process list describe the CONTAINER's own
 * network and PID namespaces. The service labels those honestly.
 */

/** CPU jiffies from one `cpu`/`cpuN` line of /proc/stat. */
export type CpuTimes = { idle: number; total: number };

/** Jiffies from the fields of one cpu line (the part after the label). */
function parseCpuFields(rest: string): CpuTimes | null {
  const fields = rest
    .trim()
    .split(/\s+/)
    .map((value) => Number(value));
  if (fields.length < 5 || fields.some((value) => !Number.isFinite(value))) return null;
  // user nice system idle iowait irq softirq steal guest guest_nice
  // guest/guest_nice are already counted inside user/nice, so the
  // total is the sum of the first eight fields only.
  const idleAll = fields[3] + fields[4];
  const total = fields.slice(0, 8).reduce((sum, value) => sum + value, 0);
  return { idle: idleAll, total };
}

/** Aggregate CPU jiffies from the first `cpu` line of /proc/stat. */
export function parseProcStatCpu(content: string): CpuTimes | null {
  for (const line of content.split('\n')) {
    if (!line.startsWith('cpu ')) continue;
    return parseCpuFields(line.slice(4));
  }
  return null;
}

/**
 * Per-core jiffies from the `cpuN` lines of /proc/stat, ordered by core
 * index. A malformed core line is skipped rather than failing the lot.
 */
export function parseProcStatPerCore(content: string): CpuTimes[] {
  const byIndex = new Map<number, CpuTimes>();
  for (const line of content.split('\n')) {
    const match = /^cpu(\d+)\s+(.*)$/.exec(line);
    if (!match) continue;
    const times = parseCpuFields(match[2]);
    if (times) byIndex.set(Number(match[1]), times);
  }
  return [...byIndex.entries()].sort((a, b) => a[0] - b[0]).map(([, times]) => times);
}

/** Busy percentage between two /proc/stat samples. Pure. */
export function cpuPercentBetween(prev: CpuTimes, next: CpuTimes): number | null {
  const totalDelta = next.total - prev.total;
  if (totalDelta <= 0) return null;
  const idleDelta = next.idle - prev.idle;
  const percent = (1 - idleDelta / totalDelta) * 100;
  return Math.round(Math.min(100, Math.max(0, percent)) * 10) / 10;
}

/** The memory figures the dashboard needs, from /proc/meminfo (bytes). */
export type MemoryInfo = { totalBytes: number; availableBytes: number };

export function parseMeminfo(content: string): MemoryInfo | null {
  let totalKb: number | null = null;
  let availableKb: number | null = null;
  for (const line of content.split('\n')) {
    const match = /^(MemTotal|MemAvailable):\s+(\d+)\s+kB/.exec(line);
    if (!match) continue;
    if (match[1] === 'MemTotal') totalKb = Number(match[2]);
    else availableKb = Number(match[2]);
  }
  if (totalKb === null || availableKb === null) return null;
  return { totalBytes: totalKb * 1024, availableBytes: availableKb * 1024 };
}

/** [1m, 5m, 15m] load averages from /proc/loadavg. */
export function parseLoadAverage(content: string): number[] {
  const parts = content.trim().split(/\s+/).slice(0, 3).map((value) => Number(value));
  return parts.length === 3 && parts.every((value) => Number.isFinite(value)) ? parts : [0, 0, 0];
}

/** Seconds since boot from /proc/uptime. */
export function parseUptime(content: string): number {
  const seconds = Number(content.trim().split(/\s+/)[0]);
  return Number.isFinite(seconds) ? seconds : 0;
}

/** One interface's cumulative counters from /proc/net/dev. */
export type NetDevCounters = { name: string; rxBytes: number; txBytes: number };

export function parseNetDev(content: string): NetDevCounters[] {
  const interfaces: NetDevCounters[] = [];
  for (const line of content.split('\n')) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const name = line.slice(0, colon).trim();
    const fields = line
      .slice(colon + 1)
      .trim()
      .split(/\s+/)
      .map((value) => Number(value));
    // rx: bytes packets errs drop fifo frame compressed multicast
    // tx: bytes packets errs drop fifo colls carrier compressed
    if (!name || fields.length < 16 || fields.some((value) => !Number.isFinite(value))) continue;
    interfaces.push({ name, rxBytes: fields[0], txBytes: fields[8] });
  }
  return interfaces;
}

/**
 * The interface owning the default route, from /proc/net/route
 * (destination 00000000). Pure. Returns null when there is none.
 */
export function parseDefaultRouteInterface(content: string): string | null {
  const lines = content.split('\n');
  for (const line of lines.slice(1)) {
    const fields = line.trim().split(/\s+/);
    if (fields.length >= 2 && fields[1] === '00000000') return fields[0];
  }
  return null;
}

/**
 * Choose which interface the network tile reports: the default-route
 * interface when known, else the busiest non-loopback interface, else
 * loopback. Pure.
 */
export function pickNetworkInterface(interfaces: NetDevCounters[], defaultRoute: string | null): NetDevCounters | null {
  if (!interfaces.length) return null;
  if (defaultRoute) {
    const routed = interfaces.find((entry) => entry.name === defaultRoute);
    if (routed) return routed;
  }
  const external = interfaces
    .filter((entry) => entry.name !== 'lo')
    .sort((a, b) => b.rxBytes + b.txBytes - (a.rxBytes + a.txBytes))[0];
  return external ?? interfaces[0];
}

/** Bytes/second between two counter readings. Pure. */
export function counterRate(prevBytes: number, nextBytes: number, elapsedSeconds: number): number | null {
  if (elapsedSeconds <= 0) return null;
  const delta = nextBytes - prevBytes;
  if (delta < 0) return null; // counter reset (interface bounced)
  return Math.round((delta / elapsedSeconds) * 10) / 10;
}

/** The fields of one /proc/<pid>/stat the process list needs. */
export type ProcessStat = {
  pid: number;
  name: string;
  /** utime + stime, in clock ticks. */
  jiffies: number;
  /** Start time in clock ticks since boot; identifies a pid incarnation. */
  startTicks: number;
  /** Resident set size, in pages. */
  rssPages: number;
};

/**
 * Parse /proc/<pid>/stat. The comm field is wrapped in parentheses and
 * may itself contain spaces and parentheses, so fields are counted from
 * the LAST closing parenthesis: the token after it is field 3 (state),
 * utime is field 14, stime 15, starttime 22 and rss field 24. Pure.
 */
export function parseProcessStat(content: string): ProcessStat | null {
  const open = content.indexOf('(');
  const close = content.lastIndexOf(')');
  if (open < 0 || close <= open) return null;
  const pid = Number(content.slice(0, open).trim());
  if (!Number.isFinite(pid)) return null;
  const name = content.slice(open + 1, close);
  const rest = content.slice(close + 1).trim().split(/\s+/);
  // rest[i] is field i+3: utime (14) -> 11, stime (15) -> 12,
  // starttime (22) -> 19, rss (24) -> 21. rest[0] is the state letter
  // (R/S/D/…), so only the fields we read are parsed as numbers.
  if (rest.length < 22) return null;
  const utime = Number(rest[11]);
  const stime = Number(rest[12]);
  const startTicks = Number(rest[19]);
  const rssPages = Number(rest[21]);
  if (![utime, stime, startTicks, rssPages].every((value) => Number.isFinite(value))) return null;
  return {
    pid,
    name,
    jiffies: utime + stime,
    startTicks,
    rssPages: Math.max(0, rssPages),
  };
}

/**
 * One process's CPU use between two samples, as a percentage of a single
 * core (the `top` convention: a fully busy core is 100). Pure.
 */
export function processCpuPercent(prevJiffies: number, nextJiffies: number, elapsedSeconds: number, ticksPerSecond = 100): number | null {
  if (elapsedSeconds <= 0 || ticksPerSecond <= 0) return null;
  const delta = nextJiffies - prevJiffies;
  if (delta < 0) return null;
  return Math.round(((delta / ticksPerSecond / elapsedSeconds) * 100) * 10) / 10;
}
