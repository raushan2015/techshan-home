import { describe, expect, it } from 'vitest';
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
} from '../src/modules/system/procfs';
import { scopeForEnvironment } from '../src/modules/system/service';

const STAT_A = [
  'cpu  100 0 100 800 0 0 0 0 0 0',
  'cpu0 50 0 50 400 0 0 0 0 0 0',
  'intr 12345',
].join('\n');
const STAT_B = [
  'cpu  150 0 150 900 0 0 0 0 0 0',
  'cpu0 75 0 75 450 0 0 0 0 0 0',
  'intr 23456',
].join('\n');

describe('parseProcStatCpu + cpuPercentBetween', () => {
  it('reads idle and total jiffies from the aggregate line only', () => {
    expect(parseProcStatCpu(STAT_A)).toEqual({ idle: 800, total: 1000 });
    expect(parseProcStatCpu(STAT_B)).toEqual({ idle: 900, total: 1200 });
  });

  it('computes the busy percentage between two samples', () => {
    const prev = parseProcStatCpu(STAT_A)!;
    const next = parseProcStatCpu(STAT_B)!;
    // 200 jiffies elapsed, 100 of them idle -> 50% busy.
    expect(cpuPercentBetween(prev, next)).toBe(50);
  });

  it('returns null when nothing elapsed or input is malformed', () => {
    const sample = parseProcStatCpu(STAT_A)!;
    expect(cpuPercentBetween(sample, sample)).toBeNull();
    expect(parseProcStatCpu('no cpu here')).toBeNull();
    expect(parseProcStatCpu('cpu  a b c')).toBeNull();
  });
});

describe('parseProcStatPerCore', () => {
  const CORES_A = [
    'cpu  400 0 400 3200 0 0 0 0 0 0',
    'cpu0 100 0 100 800 0 0 0 0 0 0',
    'cpu1 100 0 100 800 0 0 0 0 0 0',
    'cpu2 100 0 100 800 0 0 0 0 0 0',
    'cpu3 100 0 100 800 0 0 0 0 0 0',
    'intr 12345',
  ].join('\n');
  const CORES_B = [
    'cpu  575 0 575 3650 0 0 0 0 0 0',
    'cpu0 150 0 150 900 0 0 0 0 0 0',
    'cpu1 125 0 125 850 0 0 0 0 0 0',
    'cpu2 100 0 100 1000 0 0 0 0 0 0',
    'cpu3 200 0 200 800 0 0 0 0 0 0',
    'intr 23456',
  ].join('\n');

  it('parses one entry per cpuN line, ignoring the aggregate line', () => {
    const cores = parseProcStatPerCore(CORES_A);
    expect(cores).toHaveLength(4);
    expect(cores[0]).toEqual({ idle: 800, total: 1000 });
    expect(cores[3]).toEqual({ idle: 800, total: 1000 });
  });

  it('orders cores by index even when the lines are shuffled', () => {
    const shuffled = [
      'cpu2 100 0 100 800 0 0 0 0 0 0',
      'cpu0 10 0 10 80 0 0 0 0 0 0',
      'cpu1 100 0 100 800 0 0 0 0 0 0',
    ].join('\n');
    const cores = parseProcStatPerCore(shuffled);
    expect(cores.map((core) => core.total)).toEqual([100, 1000, 1000]);
  });

  it('skips malformed core lines instead of failing', () => {
    const content = ['cpu0 a b c', 'cpu1 100 0 100 800 0 0 0 0 0 0'].join('\n');
    expect(parseProcStatPerCore(content)).toEqual([{ idle: 800, total: 1000 }]);
    expect(parseProcStatPerCore('no cores here')).toEqual([]);
  });

  it('computes per-core busy percentages between two samples', () => {
    const prev = parseProcStatPerCore(CORES_A);
    const next = parseProcStatPerCore(CORES_B);
    const percents = next.map((times, index) => cpuPercentBetween(prev[index], times));
    // cpu0: 200 elapsed / 100 idle -> 50%; cpu1: 100 / 50 -> 50%;
    // cpu2: 200 / 200 -> 0%; cpu3: 200 / 0 -> 100%.
    expect(percents).toEqual([50, 50, 0, 100]);
  });
});

describe('parseMeminfo', () => {
  it('converts MemTotal and MemAvailable from kB to bytes', () => {
    const info = parseMeminfo('MemTotal:        3780596 kB\nMemFree:         2177220 kB\nMemAvailable:    2951932 kB\n');
    expect(info).toEqual({ totalBytes: 3780596 * 1024, availableBytes: 2951932 * 1024 });
  });

  it('returns null when a required field is missing', () => {
    expect(parseMeminfo('MemTotal: 100 kB\n')).toBeNull();
  });
});

describe('parseLoadAverage + parseUptime', () => {
  it('parses the three load averages', () => {
    expect(parseLoadAverage('0.52 0.31 0.18 2/234 5678\n')).toEqual([0.52, 0.31, 0.18]);
    expect(parseLoadAverage('garbage')).toEqual([0, 0, 0]);
  });

  it('parses uptime seconds', () => {
    expect(parseUptime('12345.67 89012.34\n')).toBe(12345.67);
    expect(parseUptime('')).toBe(0);
  });
});

const NET_DEV = [
  'Inter-|   Receive                                                |   Transmit',
  ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed',
  '    lo:   33443     214    0    0    0     0          0         0    33443     214    0    0    0     0       0          0',
  '  eth0: 2085686   14855    0    0    0     0          0         0  1112799   15961    0    0    0     0       0          0',
].join('\n');

const ROUTE = [
  'Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT',
  'eth0\t00000000\t0101A8C0\t0003\t0\t0\t0\t00000000\t0\t0\t0',
  'eth0\t0001A8C0\t00000000\t0001\t0\t0\t0\t00FFFFFF\t0\t0\t0',
].join('\n');

describe('parseNetDev + interface picking + counterRate', () => {
  it('parses per-interface byte counters', () => {
    expect(parseNetDev(NET_DEV)).toEqual([
      { name: 'lo', rxBytes: 33443, txBytes: 33443 },
      { name: 'eth0', rxBytes: 2085686, txBytes: 1112799 },
    ]);
  });

  it('finds the default-route interface and prefers it', () => {
    expect(parseDefaultRouteInterface(ROUTE)).toBe('eth0');
    const picked = pickNetworkInterface(parseNetDev(NET_DEV), parseDefaultRouteInterface(ROUTE));
    expect(picked?.name).toBe('eth0');
  });

  it('falls back to the busiest non-loopback interface', () => {
    const picked = pickNetworkInterface(parseNetDev(NET_DEV), null);
    expect(picked?.name).toBe('eth0');
    expect(pickNetworkInterface([], null)).toBeNull();
  });

  it('computes rates and rejects counter resets', () => {
    expect(counterRate(1000, 3000, 5)).toBe(400);
    expect(counterRate(3000, 1000, 5)).toBeNull();
    expect(counterRate(1000, 3000, 0)).toBeNull();
  });
});

describe('parseProcessStat', () => {
  it('parses pid, comm (with spaces), jiffies, start time and rss', () => {
    const stat = parseProcessStat(
      '7 (Web Content) S 1 7 7 0 -1 4194304 1000 0 0 0 300 100 0 0 20 0 1 0 5000 100000000 2500 0 0 0',
    );
    expect(stat).toEqual({ pid: 7, name: 'Web Content', jiffies: 400, startTicks: 5000, rssPages: 2500 });
  });

  it('handles comm containing parentheses', () => {
    const stat = parseProcessStat(
      '42 (weird)name) S 1 42 42 0 -1 4194304 10 0 0 0 5 5 0 0 20 0 1 0 100 5000000 100',
    );
    expect(stat?.name).toBe('weird)name');
    expect(stat?.jiffies).toBe(10);
  });

  it('returns null for malformed lines', () => {
    expect(parseProcessStat('not a stat line')).toBeNull();
    expect(parseProcessStat('7 (x) S 1 2')).toBeNull();
  });
});

describe('processCpuPercent', () => {
  it('expresses usage as a percentage of one core', () => {
    // 50 ticks at 100 Hz = 0.5 core-seconds over 5 s -> 10%.
    expect(processCpuPercent(400, 450, 5)).toBe(10);
    expect(processCpuPercent(400, 400, 5)).toBe(0);
  });

  it('rejects negative deltas and zero elapsed time', () => {
    expect(processCpuPercent(450, 400, 5)).toBeNull();
    expect(processCpuPercent(400, 450, 0)).toBeNull();
  });
});

describe('scopeForEnvironment', () => {
  it('labels the process scope honestly', () => {
    expect(scopeForEnvironment(true)).toBe('container');
    expect(scopeForEnvironment(false)).toBe('host');
  });
});
