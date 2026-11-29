<script lang="ts">
  import { onMount } from 'svelte';
  import { Cpu } from '@lucide/svelte';
  import type { UpsDeviceSetting } from '@techshan/contracts/dashboard';
  import { loadUpsDeviceSettings, saveUpsDeviceSetting } from '../../services/ups-api';

  let settings = $state<UpsDeviceSetting[] | null>(null);
  let drafts = $state<Record<string, number | null>>({});
  let busy = $state<string | null>(null);
  let message = $state<string | null>(null);
  let error = $state<string | null>(null);

  async function load() {
    try {
      const loaded = await loadUpsDeviceSettings();
      settings = loaded.settings;
      drafts = Object.fromEntries(loaded.settings.map((setting) => [setting.name, setting.value]));
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Could not load device settings.';
    }
  }

  onMount(() => void load());

  async function save(setting: UpsDeviceSetting) {
    const value = drafts[setting.name];
    if (value === null || value === undefined) return;
    busy = setting.name;
    message = null;
    error = null;
    try {
      const result = await saveUpsDeviceSetting(setting.name, value);
      if (result.verified) {
        message = `${setting.label}: saved — the device confirms ${result.value}${setting.unit ? ` ${setting.unit}` : ''}.`;
      } else {
        message = `${setting.label}: write accepted, but the device reports ${result.value ?? 'no value'} instead of ${result.requestedValue}.`;
      }
      await load();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Could not save the device setting.';
    } finally {
      busy = null;
    }
  }
</script>

<article class="ups-card" aria-label="UPS device settings">
  <h2><Cpu size={17} /> Device Settings</h2>
  <p class="ups-sub">Stored on the inverter itself (via NUT) — unlike the dashboard settings above</p>
  {#if settings}
    <div class="ups-form">
      {#each settings as setting}
        <div class="ups-device-row">
          <label>
            {setting.label}
            <span class="ups-device-input">
              <input
                type="number"
                step="1"
                min={setting.min}
                max={setting.max}
                bind:value={drafts[setting.name]}
                aria-label={setting.label}
              />
              {#if setting.unit}<span>{setting.unit}</span>{/if}
            </span>
          </label>
          <button
            class="ups-btn"
            disabled={busy !== null || drafts[setting.name] === null || drafts[setting.name] === setting.value}
            onclick={() => void save(setting)}
          >
            Save
          </button>
          <p class="ups-hint" style="grid-column: 1 / -1">
            {setting.description} Allowed range {setting.min}–{setting.max}{setting.unit ? ` ${setting.unit}` : ''};
            currently {setting.value ?? '—'}{setting.unit ? ` ${setting.unit}` : ''} on the device.
          </p>
        </div>
      {/each}
    </div>
  {:else if !error}
    <p class="ups-sub">Loading device settings…</p>
  {/if}
  {#if message}<p class="ups-ok">{message}</p>{/if}
  {#if error}<p class="ups-error">{error}</p>{/if}
</article>
