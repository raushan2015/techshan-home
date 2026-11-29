<script lang="ts">
  import { onMount } from 'svelte';
  import { BatteryCharging } from '@lucide/svelte';
  import type { UpsStatus } from '@techshan/contracts/dashboard';
  import { loadUpsStatus } from '../../services/ups-api';
  import { fmtInt, fmtNumber } from './format';
  import './ups.css';

  let { onOpen }: { onOpen: () => void } = $props();

  let status = $state<UpsStatus | null>(null);

  onMount(() => {
    const refresh = () => {
      void loadUpsStatus()
        .then((next) => (status = next))
        .catch(() => { /* keep the last known values */ });
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => window.clearInterval(timer);
  });

  const dotClass = $derived(
    status === null || status.state === 'unavailable'
      ? 'bad'
      : status.state === 'on-battery' || status.state === 'low-battery'
        ? 'warn'
        : '',
  );
</script>

<button class="glass-card ups-mini" onclick={onOpen} aria-label="Open UPS dashboard">
  <span class="ups-mini-head">
    <span class="dot {dotClass}"></span>
    <BatteryCharging size={16} />
    UPS · {status?.statusText ?? 'Checking…'}
  </span>
  <span class="ups-mini-values">
    <span>Battery <b>{fmtInt(status?.batteryChargePercent)}%</b></span>
    <span><b>{fmtNumber(status?.batteryVoltage)} V</b></span>
    <span>Load <b>{fmtInt(status?.loadPercent)}%</b></span>
    <span>In <b>{fmtNumber(status?.inputVoltage)} V</b></span>
  </span>
</button>
