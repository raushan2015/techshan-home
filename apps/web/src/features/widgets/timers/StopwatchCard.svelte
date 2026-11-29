<script lang="ts">
  import { onMount } from 'svelte';
  import { Flag, Pause, Play, RotateCcw, TimerReset } from '@lucide/svelte';
  import { formatStopwatch } from '../format';

  let elapsedMs = $state(0);
  let running = $state(false);
  let laps = $state<number[]>([]);

  let accumulatedMs = 0;
  let startedAt: number | null = null;

  onMount(() => {
    const timer = window.setInterval(() => {
      if (running && startedAt !== null) elapsedMs = accumulatedMs + (Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(timer);
  });

  function toggle() {
    if (running) {
      accumulatedMs = elapsedMs;
      startedAt = null;
      running = false;
      return;
    }
    startedAt = Date.now();
    running = true;
  }

  function lap() {
    if (!running && elapsedMs === 0) return;
    laps = [...laps, elapsedMs];
  }

  function reset() {
    running = false;
    startedAt = null;
    accumulatedMs = 0;
    elapsedMs = 0;
    laps = [];
  }

  const lapRows = $derived(
    laps.map((total, index) => ({
      n: index + 1,
      split: total - (laps[index - 1] ?? 0),
      total,
    })).reverse(),
  );
</script>

<article class="wdg-card" aria-label="Stopwatch">
  <h2><TimerReset size={17} /> Stopwatch</h2>
  <p class="wdg-sub">Lap timer, down to tenths</p>

  <p class="wdg-stopwatch-time">{formatStopwatch(elapsedMs)}</p>

  <div class="wdg-btn-row">
    <button class="wdg-btn" onclick={toggle}>
      {#if running}<Pause size={15} /> Pause{:else}<Play size={15} /> {elapsedMs > 0 ? 'Resume' : 'Start'}{/if}
    </button>
    <button class="wdg-btn" onclick={lap} disabled={elapsedMs === 0}><Flag size={15} /> Lap</button>
    <button class="wdg-btn" onclick={reset}><RotateCcw size={15} /> Reset</button>
  </div>

  {#if lapRows.length > 0}
    <ol class="wdg-laps">
      {#each lapRows.slice(0, 6) as row}
        <li><span>Lap {row.n}</span><b>+{formatStopwatch(row.split)}</b><span class="wdg-lap-total">{formatStopwatch(row.total)}</span></li>
      {/each}
    </ol>
    {#if lapRows.length > 6}<p class="wdg-foot">…and {lapRows.length - 6} earlier laps</p>{/if}
  {/if}
</article>
