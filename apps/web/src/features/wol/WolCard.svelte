<script lang="ts">
  import { onMount } from 'svelte';
  import { Power, Plus, Trash2 } from '@lucide/svelte';
  import {
    addWolDevice,
    loadWolDevices,
    removeWolDevice,
    wakeWolDevice,
    type WolDevice,
  } from '../../services/wol-api';
  import '../../features/widgets/widgets.css';

  let devices = $state<WolDevice[]>([]);
  let loaded = $state(false);
  let error = $state('');
  let feedback = $state('');
  let wakingId = $state<string | null>(null);

  let name = $state('');
  let mac = $state('');
  let broadcast = $state('');
  let adding = $state(false);

  async function refresh() {
    try {
      devices = (await loadWolDevices()).devices;
      error = '';
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load devices.';
    } finally {
      loaded = true;
    }
  }

  onMount(() => {
    void refresh();
  });

  async function wake(device: WolDevice) {
    wakingId = device.id;
    feedback = '';
    try {
      const result = await wakeWolDevice(device.id);
      feedback = `Magic packet for ${device.name} sent to ${result.targets.join(', ')}. Give the machine a few seconds to boot.`;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Wake failed.';
    } finally {
      wakingId = null;
    }
  }

  async function add() {
    if (!name.trim() || !mac.trim()) return;
    adding = true;
    error = '';
    try {
      const state = await addWolDevice({
        name: name.trim(),
        mac: mac.trim(),
        ...(broadcast.trim() ? { broadcast: broadcast.trim() } : {}),
      });
      devices = state.devices;
      name = '';
      mac = '';
      broadcast = '';
      feedback = 'Device saved. It will stay in this list until you remove it.';
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not add the device.';
    } finally {
      adding = false;
    }
  }

  async function remove(device: WolDevice) {
    try {
      devices = (await removeWolDevice(device.id)).devices;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not remove the device.';
    }
  }
</script>

<article class="wdg-card" aria-label="Wake-on-LAN">
  <h2><Power size={17} /> Wake-on-LAN</h2>
  <p class="wdg-sub">Wake machines on the home network with a magic packet</p>

  {#if error}<p class="wdg-error">{error}</p>{/if}

  {#if devices.length > 0}
    <ul class="wdg-device-list">
      {#each devices as device (device.id)}
        <li>
          <div class="wdg-device-meta">
            <b>{device.name}</b>
            <span>{device.mac}{device.broadcast ? ` · via ${device.broadcast}` : ''}</span>
          </div>
          <button class="wdg-btn small" disabled={wakingId === device.id} onclick={() => wake(device)}>
            <Power size={13} /> {wakingId === device.id ? 'Sending…' : 'Wake'}
          </button>
          <button class="wdg-icon-btn" title="Remove {device.name}" aria-label="Remove {device.name}" onclick={() => remove(device)}>
            <Trash2 size={15} />
          </button>
        </li>
      {/each}
    </ul>
  {:else if loaded}
    <p class="wdg-empty">
      No wakeable devices yet. Add the PC you want to wake below — you will need its network
      adapter's MAC address: Windows <i>Settings → Network → Hardware properties</i> or
      `ipconfig /all` ("Physical address"), Linux `ip link`, macOS <i>System Settings → Wi-Fi →
      Details</i>. Wake-on-LAN also has to be enabled in that PC's BIOS and adapter settings.
    </p>
  {:else}
    <p class="wdg-empty">Loading…</p>
  {/if}

  {#if feedback}<p class="wdg-done">{feedback}</p>{/if}

  <form
    class="wdg-form wdg-wol-form"
    onsubmit={(event) => {
      event.preventDefault();
      void add();
    }}
  >
    <label>
      Name
      <input class="wdg-input" bind:value={name} placeholder="Desktop PC" maxlength="60" />
    </label>
    <label>
      MAC address
      <input class="wdg-input" bind:value={mac} placeholder="AA:BB:CC:DD:EE:FF" maxlength="23" />
    </label>
    <label>
      Broadcast override (optional)
      <input class="wdg-input" bind:value={broadcast} placeholder="192.168.0.255" maxlength="45" />
    </label>
    <button class="wdg-btn" type="submit" disabled={adding || !name.trim() || !mac.trim()}>
      <Plus size={14} /> {adding ? 'Adding…' : 'Add device'}
    </button>
  </form>
</article>
