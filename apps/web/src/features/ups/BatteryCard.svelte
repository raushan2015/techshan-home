<script lang="ts">
  import { Battery } from '@lucide/svelte';
  import type { UpsStatus } from '@techshan/contracts/dashboard';
  import { fmtInt, fmtMinutes, fmtNumber } from './format';

  let { status }: { status: UpsStatus } = $props();

  const charge = $derived(status.batteryChargePercent ?? 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = $derived(circumference * (1 - Math.min(100, Math.max(0, charge)) / 100));
  const ringColor = $derived(charge <= 20 ? '#f87171' : charge <= 50 ? '#fbbf24' : '#4ade80');
</script>

<article class="ups-card" aria-label="Battery">
  <h2><Battery size={17} /> Battery</h2>
  <p class="ups-sub">Bank status</p>
  <div class="ups-battery-main">
    <div class="ups-gauge" role="img" aria-label={`Battery charge ${fmtInt(status.batteryChargePercent)} percent`}>
      <svg width="132" height="132" viewBox="0 0 132 132">
        <circle cx="66" cy="66" r={radius} fill="none" stroke="rgba(255,255,255,.12)" stroke-width="9" />
        <circle
          cx="66" cy="66" r={radius} fill="none" stroke={ringColor} stroke-width="9" stroke-linecap="round"
          stroke-dasharray={circumference} stroke-dashoffset={offset}
        />
      </svg>
      <div class="ups-gauge-center">
        <strong>{fmtInt(status.batteryChargePercent)}%</strong>
        <span>charge</span>
      </div>
    </div>
    <div class="ups-kv">
      <div><span>Battery voltage</span><b>{fmtNumber(status.batteryVoltage)} V</b></div>
      <div><span>Nominal</span><b>{fmtNumber(status.batteryVoltageNominal, 0)} V</b></div>
      <div><span>Est. runtime</span><b>{fmtMinutes(status.estimatedRuntimeMinutes)}</b></div>
      <div><span>State</span><b>{status.state === 'on-battery' || status.state === 'low-battery' ? 'Discharging' : 'On mains'}</b></div>
    </div>
  </div>
</article>
