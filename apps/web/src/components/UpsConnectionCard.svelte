<script lang="ts">
  import { onMount } from 'svelte';
  import { PlugZap } from '@lucide/svelte';
  import type { UpsConnection, UpsConnectionMode, UpsDetectedUps } from '../services/ups-api';
  import { detectUpsServers, loadUpsConnection, saveUpsConnection, testUpsConnection } from '../services/ups-api';

  let { onsaved }: { onsaved?: () => void } = $props();

  let connection = $state<UpsConnection | null>(null);
  let mode = $state<UpsConnectionMode>('local');
  let host = $state('');
  let port = $state(3493);
  let upsName = $state('');
  let username = $state('');
  let password = $state('');
  let detected = $state<UpsDetectedUps[]>([]);
  let loading = $state(true);
  let saving = $state(false);
  let testing = $state(false);
  let detecting = $state(false);
  let errorMessage = $state('');
  let successMessage = $state('');
  let testMessage = $state('');
  let testError = $state('');

  const localMode = $derived(mode === 'local');
  const busy = $derived(saving || testing || detecting);
  const stateLabel = $derived(
    connection?.state === 'connected' ? 'Connected'
      : connection?.state === 'connecting' ? 'Connecting…'
        : connection ? 'Disconnected' : 'Loading…',
  );

  function applyConnection(value: UpsConnection) {
    connection = value;
    mode = value.mode;
    host = value.host;
    port = value.port;
    upsName = value.upsName;
    username = value.username ?? '';
  }

  onMount(async () => {
    try {
      applyConnection(await loadUpsConnection());
    } catch {
      errorMessage = 'Could not load UPS connection settings.';
    } finally {
      loading = false;
    }
  });

  function candidate() {
    return {
      host: host.trim(),
      port: Number(port) || 3493,
      upsName: upsName.trim(),
      username: username.trim() || null,
      ...(password ? { password } : {}),
    };
  }

  async function runDetect() {
    detecting = true; errorMessage = ''; testError = ''; detected = [];
    try {
      const result = await detectUpsServers({ host: host.trim(), port: Number(port) || 3493 });
      detected = result.ups;
      if (result.ups.length === 1) {
        upsName = result.ups[0].name;
        testMessage = `Found ${result.ups[0].name} on that server.`;
      } else if (result.ups.length === 0) {
        testError = 'That server answered but does not offer any UPS.';
      }
    } catch (error) {
      testError = error instanceof Error ? error.message : 'Could not reach that NUT server.';
    } finally {
      detecting = false;
    }
  }

  async function runTest() {
    testing = true; testMessage = ''; testError = ''; successMessage = '';
    try {
      const result = await testUpsConnection(candidate());
      if (result.ok) {
        testMessage = `Connected — ${result.statusText ?? 'UPS reachable'}${result.batteryChargePercent != null ? `, battery ${result.batteryChargePercent}%` : ''}.`;
      } else {
        testError = result.error ?? 'Connection test failed.';
      }
    } catch (error) {
      testError = error instanceof Error ? error.message : 'Connection test failed.';
    } finally {
      testing = false;
    }
  }

  async function runSave() {
    saving = true; errorMessage = ''; successMessage = ''; testMessage = ''; testError = '';
    try {
      const saved = await saveUpsConnection({ mode, ...candidate(), username: username.trim() });
      password = '';
      detected = [];
      applyConnection(saved);
      successMessage = saved.state === 'connected'
        ? `Saved. The dashboard is connected to ${saved.activeEndpoint}.`
        : `Saved. The dashboard is ${saved.state} to ${saved.activeEndpoint}${saved.lastError ? ` — ${saved.lastError}` : ''}.`;
      onsaved?.();
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Could not save the UPS connection.';
    } finally {
      saving = false;
    }
  }
</script>

<section class="ups-connection-section" aria-labelledby="ups-connection-title">
  <div class="panel-section-label" id="ups-connection-title"><PlugZap size={15} /> UPS CONNECTION</div>
  <p class="weather-setting-description">Choose how this dashboard reaches your UPS: the NUT server on this machine (USB), or any NUT server over your network or Tailscale — for example a UPS in another home. The password is encrypted on this server and never sent back to the browser.</p>

  {#if connection}
    <p class="ups-status-pill {connection.state}"><span class="dot"></span>{stateLabel} — {connection.activeEndpoint}</p>
    {#if connection.state === 'disconnected' && connection.lastError}<p class="settings-message error-message" role="alert">{connection.lastError}</p>{/if}
  {/if}

  <div class="ups-mode-toggle" role="group" aria-label="Connection mode">
    <button type="button" class:active={localMode} onclick={() => (mode = 'local')} disabled={busy || loading}>This server (USB)</button>
    <button type="button" class:active={!localMode} onclick={() => (mode = 'network')} disabled={busy || loading}>Network / Remote</button>
  </div>

  <div class="ups-field-row">
    <div class="ups-host-field">
      <label class="field-label" for="ups-host">Host</label>
      <input class="oauth-field" id="ups-host" bind:value={host} placeholder="100.90.12.44 or nutserver.local" spellcheck="false" autocomplete="off" disabled={localMode || busy || loading} />
    </div>
    <div class="ups-port-field">
      <label class="field-label" for="ups-port">Port</label>
      <input class="oauth-field" id="ups-port" type="number" min="1" max="65535" bind:value={port} disabled={localMode || busy || loading} />
    </div>
  </div>

  <label class="field-label" for="ups-name">UPS name</label>
  <div class="ups-name-row">
    <input class="oauth-field" id="ups-name" bind:value={upsName} placeholder="inverter" spellcheck="false" autocomplete="off" disabled={localMode || busy || loading} />
    <button class="calendar-action-button" type="button" onclick={runDetect} disabled={localMode || busy || loading || !host.trim()}>{detecting ? 'Detecting…' : 'Detect'}</button>
  </div>
  {#if detected.length > 1}
    <div class="ups-detect-list">
      {#each detected as ups (ups.name)}
        <button type="button" class="ups-detect-item" onclick={() => { upsName = ups.name; detected = []; }}>
          <strong>{ups.name}</strong>
          {#if ups.description}<small>{ups.description}</small>{/if}
        </button>
      {/each}
    </div>
  {/if}

  <label class="field-label" for="ups-username">Username</label>
  <input class="oauth-field" id="ups-username" bind:value={username} placeholder="dashboard" spellcheck="false" autocomplete="username" disabled={localMode || busy || loading} />
  <label class="field-label" for="ups-password">Password</label>
  <input class="oauth-field" id="ups-password" type="password" bind:value={password} placeholder={connection?.passwordSet ? 'Saved securely; leave blank to keep it' : 'NUT password'} autocomplete="new-password" disabled={localMode || busy || loading} />
  {#if localMode}<p class="calendar-setup-hint">Local mode uses the NUT server configured on this machine. Switch to Network / Remote to point the dashboard at a UPS somewhere else.</p>{/if}

  <div class="calendar-actions">
    <button class="calendar-action-button" type="button" onclick={runTest} disabled={busy || loading || !host.trim() || !upsName.trim()}>{testing ? 'Testing…' : 'Test connection'}</button>
    <button class="calendar-action-button" type="button" onclick={runSave} disabled={busy || loading}>{saving ? 'Saving…' : 'Save & connect'}</button>
  </div>
  {#if testMessage}<p class="settings-message success-message" role="status">{testMessage}</p>{/if}
  {#if testError}<p class="settings-message error-message" role="alert">{testError}</p>{/if}
  {#if errorMessage}<p class="settings-message error-message" role="alert">{errorMessage}</p>{/if}
  {#if successMessage}<p class="settings-message success-message" role="status">{successMessage}</p>{/if}
</section>
