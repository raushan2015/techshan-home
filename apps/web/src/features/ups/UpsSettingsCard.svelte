<script lang="ts">
  import { onMount } from 'svelte';
  import { Settings2 } from '@lucide/svelte';
  import { loadUpsSettings, saveUpsSettings, type UpsSettings } from '../../services/ups-api';

  let settings = $state<UpsSettings | null>(null);
  let busy = $state(false);
  let message = $state<string | null>(null);
  let error = $state<string | null>(null);

  onMount(() => {
    void loadUpsSettings()
      .then((loaded) => (settings = loaded))
      .catch((caught) => (error = caught instanceof Error ? caught.message : 'Could not load settings.'));
  });

  async function save() {
    if (!settings) return;
    busy = true;
    message = null;
    error = null;
    try {
      settings = await saveUpsSettings(settings);
      message = 'Settings saved.';
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Could not save settings.';
    } finally {
      busy = false;
    }
  }
</script>

<article class="ups-card" aria-label="UPS settings">
  <h2><Settings2 size={17} /> UPS Settings</h2>
  <p class="ups-sub">Protection &amp; thresholds</p>
  {#if settings}
    <form class="ups-form" onsubmit={(event) => { event.preventDefault(); void save(); }}>
      <label>
        Low-battery threshold — {settings.lowBatteryThresholdPct}%
        <input type="range" min="5" max="50" step="1" bind:value={settings.lowBatteryThresholdPct} />
      </label>
      <div class="ups-switch-row" style="padding:0">
        <span>Auto-shutdown on low battery</span>
        <button
          type="button"
          class="ups-switch"
          role="switch"
          aria-checked={settings.autoShutdown}
          aria-label="Toggle auto-shutdown"
          onclick={() => settings && (settings.autoShutdown = !settings.autoShutdown)}
        ></button>
      </div>
      <div class="row">
        <label>Battery voltage low (V)
          <input type="number" step="0.1" min="30" max="60" bind:value={settings.batteryVoltageLow} />
        </label>
        <label>Battery voltage high (V)
          <input type="number" step="0.1" min="40" max="70" bind:value={settings.batteryVoltageHigh} />
        </label>
      </div>
      <button class="ups-btn" type="submit" disabled={busy}>Save settings</button>
      <p class="ups-hint">
        Low/high voltages drive this dashboard's charge estimate when the driver reports no charge value.
        The auto-shutdown flag is the dashboard's armed state; the host's NUT upsmon service performs the
        actual server shutdown and is configured on the host.
      </p>
    </form>
  {:else}
    <p class="ups-sub">Loading settings…</p>
  {/if}
  {#if message}<p class="ups-ok">{message}</p>{/if}
  {#if error}<p class="ups-error">{error}</p>{/if}
</article>
