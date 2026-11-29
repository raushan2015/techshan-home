<script lang="ts">
  import type { UpsStatus } from '@techshan/contracts/dashboard';
  import { fmtInt, fmtNumber, formatLoadWatts, sagVoltage } from './format';

  let { status }: { status: UpsStatus } = $props();

  const loadFraction = $derived(Math.min(100, Math.max(0, status.loadPercent ?? 0)));
  const sag = $derived(sagVoltage(status));
</script>

<div class="ups-tiles" aria-label="Live readings">
  <div class="ups-tile">
    <span>↓ Input Voltage</span>
    <strong>{fmtNumber(status.inputVoltage)} V</strong>
    <small>Nominal 230 V · {status.inputVoltage !== null ? 'Stable' : 'No data'}</small>
    {#if sag !== null}
      <small class="ups-sag">⚠ Sagged to {fmtNumber(sag)} V (latched)</small>
    {/if}
  </div>
  <div class="ups-tile">
    <span>↑ Output Voltage</span>
    <strong>{fmtNumber(status.outputVoltage)} V</strong>
    <small>Regulated · {status.outputVoltage !== null ? 'Stable' : 'No data'}</small>
  </div>
  <div class="ups-tile">
    <span>∿ Output Frequency</span>
    <strong>{fmtNumber(status.outputFrequency)} Hz</strong>
    <small>Nominal 50 Hz</small>
  </div>
  <div class="ups-tile">
    <span>Load</span>
    <strong>{fmtInt(status.loadPercent)}%</strong>
    <div class="ups-bar"><i style={`width: ${loadFraction}%`}></i></div>
    <small>{formatLoadWatts(status)} / {fmtInt(status.vaRating)} VA</small>
  </div>
</div>
