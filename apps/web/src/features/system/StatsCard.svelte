<script lang="ts">
  import { Cpu } from '@lucide/svelte';
  import type { SystemStats } from '@techshan/contracts/dashboard';
  import GaugeRing from './GaugeRing.svelte';
  import { fmtBytes, fmtUptime } from './format';

  let { stats }: { stats: SystemStats } = $props();

  const load = $derived(stats.loadAverage.map((value) => value.toFixed(2)).join(' · '));
</script>

<article class="sys-card" aria-label="Host statistics">
  <h2><Cpu size={17} /> Host</h2>
  <p class="sys-sub">CPU and memory describe the whole host, not just this app</p>
  <div class="sys-gauges">
    <GaugeRing percent={stats.cpuPercent} label="CPU" sub="busy, all cores" />
    <GaugeRing
      percent={stats.memory.percent}
      label="RAM"
      sub={`${fmtBytes(stats.memory.usedBytes)} of ${fmtBytes(stats.memory.totalBytes)}`}
    />
  </div>
  <div class="sys-kv">
    <div><span>Load average (1m · 5m · 15m)</span><b>{load}</b></div>
    <div><span>Uptime</span><b>{fmtUptime(stats.uptimeSeconds)}</b></div>
    <div><span>Memory available</span><b>{fmtBytes(stats.memory.availableBytes)}</b></div>
  </div>
</article>
