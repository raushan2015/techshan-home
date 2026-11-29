<script lang="ts">
  import { onMount } from 'svelte';
  import { Clock3, Plus, X } from '@lucide/svelte';
  import { planner } from '../planner.svelte';
  import { TIMEZONE_OPTIONS, zoneLabel } from './zones';
  import { pad2 } from '../format';

  let now = $state(new Date());
  let addChoice = $state('');

  onMount(() => {
    void planner.load();
    const timer = window.setInterval(() => (now = new Date()), 1000);
    return () => window.clearInterval(timer);
  });

  const zones = $derived(planner.state?.prefs.worldClockZones ?? []);
  const addable = $derived(TIMEZONE_OPTIONS.filter((zone) => !zones.includes(zone.id)));

  // Local analog hands (browser timezone).
  const secAngle = $derived(now.getSeconds() * 6 + now.getMilliseconds() / 1000 * 6 / 60);
  const minAngle = $derived(now.getMinutes() * 6 + now.getSeconds() * 0.1);
  const hourAngle = $derived((now.getHours() % 12) * 30 + now.getMinutes() * 0.5);

  function hand(angle: number, length: number): string {
    const rad = ((angle - 90) * Math.PI) / 180;
    return `50,50 ${50 + length * Math.cos(rad)},${50 + length * Math.sin(rad)}`;
  }

  function formatZone(zone: string): { time: string; date: string } {
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(now);
    const date = new Intl.DateTimeFormat(undefined, {
      timeZone: zone, weekday: 'short', day: 'numeric', month: 'short',
    }).format(now);
    return { time, date };
  }

  function addZone() {
    if (!addChoice || !planner.state) return;
    void planner.setPrefs({ ...planner.state.prefs, worldClockZones: [...zones, addChoice] });
    addChoice = '';
  }

  function removeZone(zone: string) {
    if (!planner.state) return;
    void planner.setPrefs({ ...planner.state.prefs, worldClockZones: zones.filter((entry) => entry !== zone) });
  }
</script>

<article class="wdg-card" aria-label="World clocks">
  <h2><Clock3 size={17} /> Clocks</h2>
  <p class="wdg-sub">Home and away — Kathmandu runs 45 minutes off the hour</p>

  <div class="wdg-clocks-top">
    <svg class="wdg-analog" viewBox="0 0 100 100" role="img" aria-label="Local analog clock">
      <circle cx="50" cy="50" r="47" class="wdg-analog-face" />
      {#each Array.from({ length: 12 }) as _, i}
        {@const a = ((i * 30 - 90) * Math.PI) / 180}
        <line
          x1={50 + 41 * Math.cos(a)} y1={50 + 41 * Math.sin(a)}
          x2={50 + 45 * Math.cos(a)} y2={50 + 45 * Math.sin(a)}
          class="wdg-analog-tick"
        />
      {/each}
      <polyline points={hand(hourAngle, 26)} class="wdg-analog-hand hour" />
      <polyline points={hand(minAngle, 38)} class="wdg-analog-hand minute" />
      <polyline points={hand(secAngle, 42)} class="wdg-analog-hand second" />
      <circle cx="50" cy="50" r="3" class="wdg-analog-pin" />
    </svg>
    <div class="wdg-local-digital">
      <strong>{pad2(now.getHours())}:{pad2(now.getMinutes())}:{pad2(now.getSeconds())}</strong>
      <span>{new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(now)}</span>
      <span class="wdg-local-zone">Local time</span>
    </div>
  </div>

  {#if zones.length === 0}
    <p class="wdg-empty">No world clocks yet — add one below.</p>
  {:else}
    <ul class="wdg-zone-list">
      {#each zones as zone (zone)}
        {@const formatted = formatZone(zone)}
        <li>
          <span class="wdg-zone-name">{zoneLabel(zone)}</span>
          <span class="wdg-zone-date">{formatted.date}</span>
          <b class="wdg-zone-time">{formatted.time}</b>
          <button class="wdg-icon-btn" onclick={() => removeZone(zone)} aria-label={`Remove ${zoneLabel(zone)}`}><X size={14} /></button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if addable.length > 0 && zones.length < 8}
    <div class="wdg-add-row">
      <select class="wdg-input" bind:value={addChoice} aria-label="Timezone to add">
        <option value="" disabled>Add a timezone…</option>
        {#each addable as zone}<option value={zone.id}>{zone.label}</option>{/each}
      </select>
      <button class="wdg-btn small" onclick={addZone} disabled={!addChoice}><Plus size={15} /> Add</button>
    </div>
  {/if}
</article>
