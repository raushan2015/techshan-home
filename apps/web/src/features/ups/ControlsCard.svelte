<script lang="ts">
  import { Bell, BellOff, Power } from '@lucide/svelte';
  import type { UpsStatus } from '@techshan/contracts/dashboard';
  import { runUpsControl, type UpsCommand } from '../../services/ups-api';
  import { upsStore } from './ups-store.svelte';
  import { commandVerification } from './command-verification.svelte';

  let { status }: { status: UpsStatus } = $props();

  let busy = $state<string | null>(null);
  let error = $state<string | null>(null);
  let pendingConfirm = $state<UpsCommand | null>(null);

  const beeperOn = $derived(status.beeperStatus === 'enabled');
  const verification = $derived(commandVerification.current);

  // Feed every refreshed status into the command verifier: this UPS
  // accepts commands silently, so a status change is the only proof.
  $effect(() => {
    commandVerification.observe(upsStore.status);
  });

  const confirmLabels: Partial<Record<UpsCommand, string>> = {
    'load.off': 'This cuts power to everything plugged into the UPS, including possibly this server. Continue?',
    'shutdown.return': 'This shuts the UPS output down; it returns when mains power comes back. Continue?',
    'shutdown.stayoff': 'This shuts the UPS output down and it STAYS off until manually started. Continue?',
  };

  async function run(command: UpsCommand) {
    if (confirmLabels[command] && pendingConfirm !== command) {
      pendingConfirm = command;
      error = null;
      return;
    }
    busy = command;
    error = null;
    const before = upsStore.status ?? status;
    try {
      await runUpsControl(command, pendingConfirm === command);
      pendingConfirm = null;
      // upsd accepting the command only means it was forwarded — the
      // verifier now watches the live status for proof it took effect.
      commandVerification.begin(command, before);
      await upsStore.refresh();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Control failed.';
    } finally {
      busy = null;
    }
  }
</script>

<article class="ups-card" aria-label="UPS controls">
  <h2><Power size={17} /> Controls</h2>
  <p class="ups-sub">UPS control · commands go through NUT on the server</p>

  <div class="ups-switch-row">
    <span>Beeper {beeperOn ? 'enabled' : 'disabled'}</span>
    <button
      class="ups-switch"
      role="switch"
      aria-checked={beeperOn}
      aria-label="Toggle beeper"
      disabled={busy !== null}
      onclick={() => void run('beeper.toggle')}
    ></button>
  </div>

  <div class="ups-btn-row">
    <button class="ups-btn" disabled={busy !== null} onclick={() => void run('test.battery.start.quick')}>
      {#if beeperOn}<Bell size={15} />{:else}<BellOff size={15} />{/if} Test Battery
    </button>
  </div>
  <div class="ups-btn-row">
    <button class="ups-btn green" disabled={busy !== null} onclick={() => void run('load.on')}>Load On</button>
    <button class="ups-btn" disabled={busy !== null} onclick={() => void run('load.off')}>Load Off</button>
  </div>

  {#if pendingConfirm}
    <div class="ups-confirm" role="alertdialog" aria-label="Confirm dangerous action">
      <p style="margin:0 0 10px">{confirmLabels[pendingConfirm]}</p>
      <div class="ups-btn-row" style="margin-top:0">
        <button class="ups-btn danger" disabled={busy !== null} onclick={() => void run(pendingConfirm!)}>Yes, do it</button>
        <button class="ups-btn" onclick={() => (pendingConfirm = null)}>Cancel</button>
      </div>
    </div>
  {/if}

  <div class="ups-danger-zone">
    <h3>⚠ Shutdown</h3>
    <p>Guarded actions — these shut down the UPS output and everything it feeds.</p>
    <div class="ups-btn-row">
      <button class="ups-btn danger" disabled={busy !== null} onclick={() => void run('shutdown.return')}>Shutdown · Return on Mains</button>
      <button class="ups-btn danger" disabled={busy !== null} onclick={() => void run('shutdown.stayoff')}>Shutdown · Stay Off</button>
    </div>
    <div class="ups-btn-row">
      <button class="ups-btn" disabled={busy !== null} onclick={() => void run('shutdown.stop')}>Cancel Pending Shutdown</button>
    </div>
  </div>

  {#if busy}<p class="ups-sub" style="margin-top:10px">Sending {busy}…</p>{/if}
  {#if verification}
    {#if verification.phase === 'confirming'}
      <p class="ups-verify">⏳ {verification.message}</p>
    {:else if verification.phase === 'confirmed'}
      <p class="ups-ok">✓ {verification.message}</p>
    {:else}
      <p class="ups-error">
        ⚠ {verification.message}
        <button class="ups-dismiss" onclick={() => commandVerification.dismiss()}>Dismiss</button>
      </p>
    {/if}
  {/if}
  {#if error}<p class="ups-error">{error}</p>{/if}
</article>
