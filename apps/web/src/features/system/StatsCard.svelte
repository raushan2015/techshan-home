<script lang="ts">
  import { Cpu } from '@lucide/svelte';
  import type { SystemStats } from '@techshan/contracts/dashboard';
  import GaugeRing from './GaugeRing.svelte';
  import { fmtBytes, fmtUptime, gaugeColor } from './format';

  let { stats }: { stats: SystemStats } = $props();

  const load = $derived(stats.loadAverage.map((value) => value.toFixed(2)).join(' · '));
  const cpuSub = $derived(stats.coreCount > 0 ? `busy, all ${stats.coreCount} cores` : 'busy, all cores');
</script>

<article class="sys-card" aria-label="Host statistics">
  <h2><Cpu size={17} /> Host</h2>
  <p class="sys-sub">CPU and memory describe the whole host, not just this app</p>
  <div class="sys-gauges">
    <GaugeRing percent={stats.cpuPercent} label="CPU" sub={cpuSub} />
    <GaugeRing
      percent={stats.memory.percent}
      label="RAM"
      sub={`${fmtBytes(stats.memory.usedBytes)} of ${fmtBytes(stats.memory.totalBytes)}`}
    />
  </div>
  {#if stats.perCoreCpuPercent.length}
    <div class="sys-cores">
      <div class="sys-cores-head"><span>Per-core load</span><b>{stats.coreCount} {stats.coreCount === 1 ? 'core' : 'cores'}</b></div>
      {#each stats.perCoreCpuPercent as percent, index (index)}
        <div class="sys-core-row">
          <span class="sys-core-name">Core {index}</span>
          <div class="sys-bar sys-core-bar"><i style="width:{percent === null ? 0 : Math.min(100, Math.max(0, percent))}%;background:{gaugeColor(percent)}"></i></div>
          <b class="sys-core-value">{percent === null ? '—' : `${Math.round(percent)}%`}</b>
        </div>
      {/each}
    </div>
  {/if}
  <div class="sys-kv">
    <div><span>Load average (1m · 5m · 15m)</span><b>{load}</b></div>
    <div><span>Uptime</span><b>{fmtUptime(stats.uptimeSeconds)}</b></div>
    <div><span>Memory available</span><b>{fmtBytes(stats.memory.availableBytes)}</b></div>
  </div>
</article>
