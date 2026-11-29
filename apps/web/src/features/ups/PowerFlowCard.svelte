<script lang="ts">
  import { Zap } from '@lucide/svelte';
  import type { UpsStatus } from '@techshan/contracts/dashboard';
  import { fmtInt, fmtNumber, formatLoadWatts } from './format';

  let { status }: { status: UpsStatus } = $props();

  const onBattery = $derived(status.state === 'on-battery' || status.state === 'low-battery');

  const chips = $derived(
    [
      status.flags.shutdownPending ? 'Shutdown pending' : null,
      status.flags.bypassActive ? 'On bypass — not protected' : null,
      status.flags.avrMode === 'trim' ? 'AVR Trim' : null,
      status.flags.avrMode === 'boost' ? 'AVR Boost' : null,
      status.flags.testInProgress ? 'Battery test running' : null,
      status.flags.replaceBattery ? 'Replace battery' : null,
    ].filter((chip): chip is string => chip !== null),
  );
</script>

<article class="ups-card" aria-label="Power flow">
  <h2><Zap size={17} /> Power Flow</h2>
  <p class="ups-sub">{onBattery ? 'Mains is down — the battery is feeding the load' : 'Live flow from mains through UPS to home'}</p>
  {#if status.alarm}
    <p class="ups-alarm" role="alert">⚠ UPS alarm: {status.alarm}</p>
  {/if}
  {#if chips.length}
    <div class="ups-chips" aria-label="Active UPS modes">
      {#each chips as chip}
        <span class="ups-chip">{chip}</span>
      {/each}
    </div>
  {/if}
  <div class="ups-flow">
    <div class="ups-flow-node" class:dim={onBattery}>
      <strong>GRID</strong>
      <span>{fmtNumber(status.inputVoltage)} V</span>
    </div>
    <span class="ups-flow-arrow" aria-hidden="true">{onBattery ? '✕' : '→'}</span>
    <div class="ups-flow-node">
      <strong>INVERTER / UPS</strong>
      <span>{status.state === 'unavailable' ? '—' : 'Active'}</span>
    </div>
    <span class="ups-flow-arrow" aria-hidden="true">→</span>
    <div class="ups-flow-node">
      <strong>HOME LOAD</strong>
      <span>{fmtInt(status.loadPercent)}% · {formatLoadWatts(status)}</span>
    </div>
  </div>
  <span class="ups-battery-bank">
    {fmtInt(status.batteryVoltageNominal)} V BATTERY BANK · {fmtNumber(status.batteryVoltage)} V · {fmtInt(status.batteryChargePercent)}%
  </span>
  <p class="ups-flow-caption">Path: Grid → UPS/Inverter → Load · Battery {onBattery ? 'discharging' : 'charging from bus'}</p>
</article>
