<script lang="ts">
  import { HardDrive } from '@lucide/svelte';
  import type { SystemStats } from '@techshan/contracts/dashboard';
  import { fmtBytes, gaugeColor } from './format';

  let { stats }: { stats: SystemStats } = $props();
</script>

<article class="sys-card" aria-label="Disks">
  <h2><HardDrive size={17} /> Disks</h2>
  <p class="sys-sub">Host drives, mounted read-only into this app</p>
  {#if stats.disks.length}
    <div class="sys-disks">
      {#each stats.disks as disk}
        <div class="sys-disk">
          <div class="sys-disk-head">
            <span class="sys-disk-mount">{disk.label}</span>
            <b>{Math.round(disk.percent)}%</b>
          </div>
          <div class="sys-bar"><i style="width:{Math.min(100, Math.max(0, disk.percent))}%;background:{gaugeColor(disk.percent)}"></i></div>
          <p class="sys-disk-sub">{fmtBytes(disk.usedBytes)} used of {fmtBytes(disk.totalBytes)}</p>
        </div>
      {/each}
    </div>
  {:else}
    <p class="sys-sub">No filesystems could be read.</p>
  {/if}
</article>
