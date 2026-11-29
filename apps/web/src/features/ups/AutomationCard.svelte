<script lang="ts">
  import { onMount } from 'svelte';
  import { CalendarClock } from '@lucide/svelte';
  import {
    cancelUpsTimer,
    loadUpsAutomation,
    saveUpsAutomation,
    startUpsTimer,
    type UpsAutomationState,
  } from '../../services/ups-api';
  import { fmtTime } from './format';

  let automation = $state<UpsAutomationState | null>(null);
  let busy = $state(false);
  let message = $state<string | null>(null);
  let error = $state<string | null>(null);
  let shutdownMinutes = $state(30);
  let restartMinutes = $state(5);

  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  async function refresh() {
    automation = await loadUpsAutomation();
  }

  onMount(() => {
    void refresh().catch((caught) => (error = caught instanceof Error ? caught.message : 'Could not load automation.'));
  });

  async function act(action: () => Promise<UpsAutomationState>, okText: string) {
    busy = true;
    message = null;
    error = null;
    try {
      automation = await action();
      message = okText;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Automation update failed.';
    } finally {
      busy = false;
    }
  }

  function saveSelfTest() {
    if (!automation) return;
    void act(() => saveUpsAutomation({ selfTest: automation!.selfTest }), 'Self-test schedule saved.');
  }
</script>

<article class="ups-card" aria-label="Automation">
  <h2><CalendarClock size={17} /> Automation</h2>
  <p class="ups-sub">Scheduled actions &amp; timers</p>

  {#if automation}
    <form class="ups-form" onsubmit={(event) => { event.preventDefault(); saveSelfTest(); }}>
      <div class="ups-switch-row" style="padding:0">
        <span>Weekly battery self-test</span>
        <button
          type="button"
          class="ups-switch"
          role="switch"
          aria-checked={automation.selfTest.enabled}
          aria-label="Toggle weekly self-test"
          onclick={() => automation && (automation.selfTest.enabled = !automation.selfTest.enabled)}
        ></button>
      </div>
      <div class="row">
        <label>Day
          <select bind:value={automation.selfTest.weekday}>
            {#each weekdays as day, index}<option value={index}>{day}</option>{/each}
          </select>
        </label>
        <label>Time
          <input type="time" bind:value={automation.selfTest.time} />
        </label>
      </div>
      <button class="ups-btn" type="submit" disabled={busy}>Save schedule</button>
    </form>

    <div class="ups-form" style="margin-top:16px">
      <div class="row">
        <label>Shutdown timer (min)
          <input type="number" min="1" max="1440" bind:value={shutdownMinutes} />
        </label>
        <label>Restart timer (min)
          <input type="number" min="1" max="1440" bind:value={restartMinutes} />
        </label>
      </div>
      <div class="ups-btn-row" style="margin-top:0">
        <button class="ups-btn" disabled={busy} onclick={() => void act(() => startUpsTimer('shutdown', shutdownMinutes), 'Shutdown timer started.')}>Start Shutdown Timer</button>
        <button class="ups-btn" disabled={busy} onclick={() => void act(() => startUpsTimer('restart', restartMinutes), 'Restart timer started.')}>Start Restart Timer</button>
      </div>
      {#if automation.activeTimer}
        <p class="ups-sub" style="margin:0">
          ⏱ {automation.activeTimer.kind === 'shutdown' ? 'Shutdown' : 'Restart'} timer fires at {fmtTime(automation.activeTimer.expiresAt)}
        </p>
        <button class="ups-btn" disabled={busy} onclick={() => void act(() => cancelUpsTimer(), 'Timer cancelled.')}>Cancel Timer</button>
      {/if}
    </div>
  {:else}
    <p class="ups-sub">Loading automation…</p>
  {/if}

  {#if message}<p class="ups-ok">{message}</p>{/if}
  {#if error}<p class="ups-error">{error}</p>{/if}
</article>
