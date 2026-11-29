<script lang="ts">
  import { onMount } from 'svelte';
  import { Hourglass, Pause, Play, RotateCcw } from '@lucide/svelte';
  import ProgressRing from './ProgressRing.svelte';
  import { formatClock } from '../format';

  const PRESETS = [1, 5, 10, 15, 30];

  let selectedMin = $state(10);
  let remainingSec = $state(10 * 60);
  let running = $state(false);
  let finished = $state(false);

  let endAt: number | null = null;

  const fraction = $derived(remainingSec / (selectedMin * 60));

  onMount(() => {
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  });

  function tick() {
    if (!running || endAt === null) return;
    remainingSec = Math.max(0, (endAt - Date.now()) / 1000);
    if (remainingSec <= 0) {
      running = false;
      endAt = null;
      finished = true;
    }
  }

  function pick(minutes: number) {
    selectedMin = minutes;
    running = false;
    endAt = null;
    finished = false;
    remainingSec = minutes * 60;
  }

  function toggle() {
    if (running) {
      running = false;
      endAt = null;
      return;
    }
    if (finished || remainingSec <= 0) remainingSec = selectedMin * 60;
    finished = false;
    endAt = Date.now() + remainingSec * 1000;
    running = true;
  }

  function reset() {
    pick(selectedMin);
  }
</script>

<article class="wdg-card" aria-label="Quick timer">
  <h2><Hourglass size={17} /> Quick timer</h2>
  <p class="wdg-sub">One-tap countdowns for the kitchen and beyond</p>

  <div class="wdg-mode-chips" role="group" aria-label="Timer length">
    {#each PRESETS as minutes}
      <button class="wdg-chip" class:active={selectedMin === minutes} onclick={() => pick(minutes)}>{minutes}m</button>
    {/each}
  </div>

  <div class="wdg-ring-wrap">
    <ProgressRing fraction={fraction} size={148}>
      <strong class="wdg-ring-time">{formatClock(Math.ceil(remainingSec))}</strong>
      <span class="wdg-ring-label">{finished ? "Time's up" : running ? 'Counting down' : 'Ready'}</span>
    </ProgressRing>
  </div>

  {#if finished}<p class="wdg-done">Time's up!</p>{/if}

  <div class="wdg-btn-row">
    <button class="wdg-btn" onclick={toggle}>
      {#if running}<Pause size={15} /> Pause{:else}<Play size={15} /> Start{/if}
    </button>
    <button class="wdg-btn" onclick={reset}><RotateCcw size={15} /> Reset</button>
  </div>
</article>
