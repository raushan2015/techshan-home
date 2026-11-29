<script lang="ts">
  import { Zap } from '@lucide/svelte';
  import type { UpsEventsResponse } from '@techshan/contracts/dashboard';
  import { fmtDuration, fmtTime } from './format';

  let { data }: { data: UpsEventsResponse | null } = $props();
</script>

<article class="ups-card" aria-label="Outage log and statistics">
  <h2><Zap size={17} /> Outage Log &amp; Stats</h2>
  <p class="ups-sub">Overview from recorded mains failures</p>
  {#if data}
    <div class="ups-stat-tiles">
      <div><span>Total Outages</span><strong>{data.stats.totalOutages}</strong></div>
      <div><span>This Month</span><strong>{data.stats.outagesThisMonth}</strong></div>
      <div><span>Total Backup Time</span><strong>{fmtDuration(data.stats.totalBackupSeconds)}</strong></div>
    </div>
    <p class="ups-sub">Last outage: {fmtTime(data.stats.lastOutageAt)}</p>
    {#if data.outages.length}
      <ul class="ups-list">
        {#each data.outages.slice(0, 5) as outage}
          <li>
            <span class="dot" style="background:#f87171"></span>
            <time>{fmtTime(outage.startedAt)}</time>
            <span>
              Outage · {outage.endedAt ? fmtDuration(outage.durationSeconds) : 'still running'}
              {#if outage.minBatteryVoltage !== null} · battery dropped to {outage.minBatteryVoltage.toFixed(1)} V{/if}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="ups-sub" style="margin:0">No outages recorded yet — the log fills in when mains power fails.</p>
    {/if}
  {:else}
    <p class="ups-sub">Loading outage data…</p>
  {/if}
</article>
