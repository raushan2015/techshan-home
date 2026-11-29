<script lang="ts">
  import { onMount } from 'svelte';
  import { Gauge } from '@lucide/svelte';
  import { timeProgress } from './progress';

  let now = $state(new Date());

  onMount(() => {
    const timer = window.setInterval(() => (now = new Date()), 30_000);
    return () => window.clearInterval(timer);
  });

  const progress = $derived(timeProgress(now));

  const rows = $derived([
    { label: 'Day', value: progress.day },
    { label: 'Week', value: progress.week },
    { label: 'Month', value: progress.month },
    { label: 'Year', value: progress.year },
  ]);

  function percent(value: number): string {
    return `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;
  }
</script>

<article class="wdg-card" aria-label="Time progress">
  <h2><Gauge size={17} /> Time progress</h2>
  <p class="wdg-sub">How far along we are</p>

  <div class="wdg-progress-rows">
    {#each rows as row}
      <div class="wdg-progress-row">
        <span class="wdg-progress-label">{row.label}</span>
        <div class="wdg-bar"><i style="width:{(row.value * 100).toFixed(1)}%"></i></div>
        <b class="wdg-progress-value">{percent(row.value)}</b>
      </div>
    {/each}
  </div>
</article>
