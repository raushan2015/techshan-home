<script lang="ts">
  import { onMount } from 'svelte';
  import { CalendarClock, Pencil, Trash2 } from '@lucide/svelte';
  import { pad2 } from '../format';

  const STORAGE_KEY = 'techshan.widgets.countdown';

  type Countdown = { target: string; label: string };

  let saved = $state<Countdown | null>(null);
  let editing = $state(false);
  let now = $state(new Date());
  let labelInput = $state('');
  let targetInput = $state('');

  onMount(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw) as Countdown;
    } catch {
      saved = null;
    }
    if (!saved) editing = true;
    const timer = window.setInterval(() => (now = new Date()), 1000);
    return () => window.clearInterval(timer);
  });

  const parts = $derived.by(() => {
    if (!saved) return null;
    const diffMs = new Date(saved.target).getTime() - now.getTime();
    const past = diffMs < 0;
    const totalSec = Math.floor(Math.abs(diffMs) / 1000);
    return {
      past,
      days: Math.floor(totalSec / 86_400),
      hours: Math.floor((totalSec % 86_400) / 3600),
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60,
    };
  });

  function toLocalInput(iso: string): string {
    const date = new Date(iso);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
  }

  function openEditor() {
    labelInput = saved?.label ?? '';
    targetInput = saved ? toLocalInput(saved.target) : toLocalInput(new Date(Date.now() + 3_600_000).toISOString());
    editing = true;
  }

  function save() {
    if (!targetInput) return;
    const target = new Date(targetInput);
    if (Number.isNaN(target.getTime())) return;
    saved = { target: target.toISOString(), label: labelInput.trim() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    editing = false;
  }

  function clear() {
    saved = null;
    localStorage.removeItem(STORAGE_KEY);
    editing = true;
  }
</script>

<article class="wdg-card" aria-label="Countdown">
  <h2><CalendarClock size={17} /> Countdown</h2>
  <p class="wdg-sub">{saved?.label ? saved.label : 'Count down to a moment that matters'}</p>

  {#if editing}
    <div class="wdg-form">
      <label>
        Label
        <input class="wdg-input" type="text" maxlength="60" placeholder="e.g. Flight to Kathmandu" bind:value={labelInput} />
      </label>
      <label>
        Date &amp; time
        <input class="wdg-input" type="datetime-local" bind:value={targetInput} />
      </label>
      <div class="wdg-btn-row">
        <button class="wdg-btn" onclick={save} disabled={!targetInput}>Save countdown</button>
        {#if saved}<button class="wdg-btn" onclick={() => (editing = false)}>Cancel</button>{/if}
      </div>
    </div>
  {:else if saved && parts}
    <p class="wdg-countdown-target">
      {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(saved.target))}
    </p>
    {#if parts.past}
      <p class="wdg-done">That moment has arrived — {parts.days > 0 ? `${parts.days}d ` : ''}{parts.hours}h {pad2(parts.minutes)}m ago.</p>
    {:else}
      <div class="wdg-countdown-grid">
        <div><strong>{parts.days}</strong><span>days</span></div>
        <div><strong>{parts.hours}</strong><span>hours</span></div>
        <div><strong>{pad2(parts.minutes)}</strong><span>min</span></div>
        <div><strong>{pad2(parts.seconds)}</strong><span>sec</span></div>
      </div>
    {/if}
    <div class="wdg-btn-row">
      <button class="wdg-btn" onclick={openEditor}><Pencil size={15} /> Edit</button>
      <button class="wdg-btn" onclick={clear}><Trash2 size={15} /> Clear</button>
    </div>
  {/if}
</article>
