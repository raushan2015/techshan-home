<script lang="ts">
  import { onMount } from 'svelte';
  import { Pause, Play, RotateCcw, Timer } from '@lucide/svelte';
  import ProgressRing from './ProgressRing.svelte';
  import { formatClock } from '../format';

  const DURATIONS = { focus: 25 * 60, break: 5 * 60 } as const;
  const STORAGE_KEY = 'techshan.widgets.pomodoroSessions';

  type Mode = keyof typeof DURATIONS;

  let mode = $state<Mode>('focus');
  let remainingSec = $state(DURATIONS.focus);
  let running = $state(false);
  let finished = $state(false);
  let sessions = $state(0);

  let endAt: number | null = null;
  let timer: number | undefined;

  const totalSec = $derived(DURATIONS[mode]);
  const fraction = $derived(remainingSec / totalSec);

  onMount(() => {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    if (Number.isFinite(stored) && stored > 0) sessions = Math.floor(stored);
    timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  });

  function tick() {
    if (!running || endAt === null) return;
    remainingSec = Math.max(0, (endAt - Date.now()) / 1000);
    if (remainingSec <= 0) complete();
  }

  function complete() {
    running = false;
    endAt = null;
    finished = true;
    if (mode === 'focus') {
      sessions += 1;
      localStorage.setItem(STORAGE_KEY, String(sessions));
    }
  }

  function toggle() {
    if (running) {
      running = false;
      endAt = null;
      return;
    }
    if (finished || remainingSec <= 0) reset();
    finished = false;
    endAt = Date.now() + remainingSec * 1000;
    running = true;
  }

  function reset() {
    running = false;
    endAt = null;
    finished = false;
    remainingSec = DURATIONS[mode];
  }

  function setMode(next: Mode) {
    mode = next;
    reset();
  }
</script>

<article class="wdg-card" aria-label="Pomodoro timer">
  <h2><Timer size={17} /> Pomodoro</h2>
  <p class="wdg-sub">Focus in 25-minute sprints, rest for 5</p>

  <div class="wdg-mode-chips" role="group" aria-label="Timer mode">
    <button class="wdg-chip" class:active={mode === 'focus'} onclick={() => setMode('focus')}>Focus · 25m</button>
    <button class="wdg-chip" class:active={mode === 'break'} onclick={() => setMode('break')}>Break · 5m</button>
  </div>

  <div class="wdg-ring-wrap">
    <ProgressRing fraction={fraction} size={148}>
      <strong class="wdg-ring-time">{formatClock(Math.ceil(remainingSec))}</strong>
      <span class="wdg-ring-label">{finished ? (mode === 'focus' ? 'Focus complete' : 'Break over') : mode === 'focus' ? 'Focus' : 'Break'}</span>
    </ProgressRing>
  </div>

  {#if finished}
    <p class="wdg-done">{mode === 'focus' ? 'Nice work — time for a break.' : 'Break over — ready when you are.'}</p>
  {/if}

  <div class="wdg-btn-row">
    <button class="wdg-btn" onclick={toggle}>
      {#if running}<Pause size={15} /> Pause{:else}<Play size={15} /> {finished || remainingSec < totalSec ? 'Start again' : 'Start'}{/if}
    </button>
    <button class="wdg-btn" onclick={reset}><RotateCcw size={15} /> Reset</button>
  </div>

  <p class="wdg-foot">Completed focus sessions: <b>{sessions}</b></p>
</article>
