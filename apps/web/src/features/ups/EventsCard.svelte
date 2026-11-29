<script lang="ts">
  import type { UpsEventsResponse } from '@techshan/contracts/dashboard';
  import { fmtClock } from './format';

  let { data }: { data: UpsEventsResponse | null } = $props();

  const dotColors: Record<string, string> = {
    'mains-lost': '#f87171',
    'mains-restored': '#4ade80',
    'low-battery': '#fbbf24',
    'battery-ok': '#4ade80',
    'self-test': '#60a5fa',
    control: '#c084fc',
    info: '#9ca3af',
    'voltage-sag': '#fb923c',
    bypass: '#facc15',
    'shutdown-pending': '#f87171',
    alarm: '#ef4444',
  };
</script>

<article class="ups-card" aria-label="UPS events">
  <h2>☰ Events — Activity Log</h2>
  <p class="ups-sub">Recent system events</p>
  {#if data && data.events.length}
    <ul class="ups-list">
      {#each data.events.slice(0, 10) as event}
        <li>
          <span class="dot" style={`background:${dotColors[event.type] ?? '#9ca3af'}`}></span>
          <time>{fmtClock(event.time)}</time>
          <span>{event.message}</span>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="ups-sub" style="margin:0">No events yet — status changes, controls and self-tests will appear here.</p>
  {/if}
</article>
