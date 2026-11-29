<script lang="ts">
  import { ListOrdered } from '@lucide/svelte';
  import type { SystemStats } from '@techshan/contracts/dashboard';
  import { fmtBytes, fmtPercent } from './format';

  let { stats }: { stats: SystemStats } = $props();

  const inContainer = $derived(stats.processScope === 'container');
</script>

<article class="sys-card" aria-label="Processes">
  <h2><ListOrdered size={17} /> {inContainer ? 'App processes' : 'Processes'}</h2>
  <p class="sys-sub">
    {inContainer
      ? 'Top processes inside this app’s container — the host’s other processes are not visible from here'
      : 'Top processes on the host by CPU'}
  </p>
  {#if stats.processes.length}
    <table class="sys-procs">
      <thead>
        <tr><th>Process</th><th>PID</th><th>CPU</th><th>Memory</th></tr>
      </thead>
      <tbody>
        {#each stats.processes as proc}
          <tr>
            <td class="sys-proc-name">{proc.name}</td>
            <td>{proc.pid}</td>
            <td>{fmtPercent(proc.cpuPercent)}</td>
            <td>{fmtBytes(proc.memoryBytes)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="sys-sub">No processes could be read.</p>
  {/if}
</article>
