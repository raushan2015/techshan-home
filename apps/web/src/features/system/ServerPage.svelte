<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowLeft } from '@lucide/svelte';
  import type { SystemStats } from '@techshan/contracts/dashboard';
  import { systemStore } from './system-store.svelte';
  import StatsCard from './StatsCard.svelte';
  import NetworkCard from './NetworkCard.svelte';
  import SystemHistoryChart from './SystemHistoryChart.svelte';
  import DisksCard from './DisksCard.svelte';
  import ProcessesCard from './ProcessesCard.svelte';
  import DockerCard from './DockerCard.svelte';
  import LiveValuesCard from '../notifications/LiveValuesCard.svelte';
  import './system.css';

  let { onBack }: { onBack: () => void } = $props();

  onMount(() => {
    systemStore.start();
    return () => systemStore.stop();
  });

  const stats = $derived(systemStore.stats);

  const emptyStats: SystemStats = {
    sampledAt: '',
    cpuPercent: null,
    coreCount: 0,
    perCoreCpuPercent: [],
    loadAverage: [0, 0, 0],
    memory: { totalBytes: 0, usedBytes: 0, availableBytes: 0, percent: 0 },
    uptimeSeconds: 0,
    disks: [],
    network: { interface: '—', rxBytesPerSec: null, txBytesPerSec: null },
    processScope: 'container',
    processes: [],
  };
</script>

<section class="sys-panel" aria-label="Server dashboard">
  <div class="sys-page-head">
    <button class="sys-back" onclick={onBack}><ArrowLeft size={15} /> Home</button>
    <h1>Server</h1>
    <span class="sys-pill {stats ? '' : 'unavailable'}">
      <span class="dot"></span>{stats ? 'Monitoring live' : 'Loading…'}
    </span>
  </div>

  {#if systemStore.error}<p class="sys-error">{systemStore.error}</p>{/if}

  <div class="sys-grid">
    <StatsCard stats={stats ?? emptyStats} />
    <NetworkCard stats={stats ?? emptyStats} />
    <SystemHistoryChart history={systemStore.history} />
    <DisksCard stats={stats ?? emptyStats} />
    <ProcessesCard stats={stats ?? emptyStats} />
    <DockerCard docker={systemStore.docker} />
    <LiveValuesCard />
  </div>
</section>
