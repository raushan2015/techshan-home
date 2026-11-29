<script lang="ts">
  import { Zap } from '@lucide/svelte';
  import type { UpsStatus } from '@techshan/contracts/dashboard';
  import { fmtInt, fmtNumber, formatLoadWatts } from './format';

  let { status }: { status: UpsStatus } = $props();

  const onBattery = $derived(status.state === 'on-battery' || status.state === 'low-battery');
</script>

<article class="ups-card" aria-label="Power flow">
  <h2><Zap size={17} /> Power Flow</h2>
  <p class="ups-sub">{onBattery ? 'Mains is down — the battery is feeding the load' : 'Live flow from mains through UPS to home'}</p>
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
