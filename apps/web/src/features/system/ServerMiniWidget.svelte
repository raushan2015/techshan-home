<script lang="ts">
  import { onMount } from 'svelte';
  import { Server } from '@lucide/svelte';
  import type { SystemDockerResponse, SystemStats } from '@techshan/contracts/dashboard';
  import { loadDockerContainers, loadSystemStats } from '../../services/system-api';
  import { fmtPercent } from './format';
  import './system.css';

  let { onOpen }: { onOpen: () => void } = $props();

  let stats = $state<SystemStats | null>(null);
  let docker = $state<SystemDockerResponse | null>(null);

  onMount(() => {
    const refresh = () => {
      void loadSystemStats()
        .then((next) => (stats = next.current))
        .catch(() => { /* keep the last known values */ });
      void loadDockerContainers()
        .then((next) => (docker = next))
        .catch(() => { /* keep the last known values */ });
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => window.clearInterval(timer);
  });

  const runningCount = $derived(docker?.containers.filter((container) => container.state === 'running').length ?? null);
  const totalCount = $derived(docker?.containers.length ?? null);
  const stressed = $derived((stats?.cpuPercent ?? 0) >= 85 || (stats?.memory?.percent ?? 0) >= 85);
  const dotClass = $derived(stats === null ? 'bad' : stressed ? 'warn' : '');
</script>

<button class="glass-card sys-mini" onclick={onOpen} aria-label="Open server dashboard">
  <span class="sys-mini-head">
    <span class="dot {dotClass}"></span>
    <Server size={16} />
    Server · {stats ? 'Live' : 'Checking…'}
  </span>
  <span class="sys-mini-values">
    <span>CPU <b>{fmtPercent(stats?.cpuPercent)}</b></span>
    <span>RAM <b>{fmtPercent(stats?.memory?.percent)}</b></span>
    <span>Docker <b>{runningCount !== null && totalCount !== null ? `${runningCount}/${totalCount} running` : '—'}</b></span>
  </span>
</button>
