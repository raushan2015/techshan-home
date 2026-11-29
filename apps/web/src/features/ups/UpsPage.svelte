<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowLeft, Info } from '@lucide/svelte';
  import type { UpsStatus } from '@techshan/contracts/dashboard';
  import { upsStore } from './ups-store.svelte';
  import PowerFlowCard from './PowerFlowCard.svelte';
  import BatteryCard from './BatteryCard.svelte';
  import LiveReadings from './LiveReadings.svelte';
  import HistoryChart from './HistoryChart.svelte';
  import ControlsCard from './ControlsCard.svelte';
  import AutomationCard from './AutomationCard.svelte';
  import OutageStats from './OutageStats.svelte';
  import EventsCard from './EventsCard.svelte';
  import UpsSettingsCard from './UpsSettingsCard.svelte';
  import DeviceSettingsCard from './DeviceSettingsCard.svelte';
  import './ups.css';

  let { onBack }: { onBack: () => void } = $props();

  onMount(() => {
    upsStore.start();
    return () => upsStore.stop();
  });

  const status = $derived(upsStore.status);
  const pillClass = $derived(
    status === null || status.state === 'unavailable'
      ? 'unavailable'
      : status.state === 'on-battery'
        ? 'on-battery'
        : status.state === 'low-battery'
          ? 'low-battery'
          : '',
  );

  const emptyStatus: UpsStatus = {
    state: 'unavailable', statusFlags: [], statusText: 'Loading…',
    flags: { bypassActive: false, avrMode: null, testInProgress: false, shutdownPending: false, replaceBattery: false },
    alarm: null,
    inputVoltage: null, inputFaultVoltage: null, outputVoltage: null, outputFrequency: null,
    loadPercent: null, loadWatts: null, vaRating: null, batteryVoltage: null,
    batteryChargePercent: null, batteryVoltageNominal: null, beeperStatus: null,
    estimatedRuntimeMinutes: null, autoShutdownArmed: false, updatedAt: null,
  };
</script>

<section class="ups-panel" aria-label="UPS dashboard">
  <div class="ups-page-head">
    <button class="ups-back" onclick={onBack}><ArrowLeft size={15} /> Home</button>
    <h1>UPS — Inverter</h1>
    <span class="ups-pill {pillClass}"><span class="dot"></span>{status?.statusText ?? 'Loading…'}</span>
  </div>

  {#if upsStore.error}<p class="ups-error">{upsStore.error}</p>{/if}

  <div class="ups-grid">
    <PowerFlowCard status={status ?? emptyStatus} />
    <BatteryCard status={status ?? emptyStatus} />
    <LiveReadings status={status ?? emptyStatus} />
    <HistoryChart history={upsStore.history} range={upsStore.range} onRangeChange={(range) => void upsStore.setRange(range)} />
    <ControlsCard status={status ?? emptyStatus} />
    <OutageStats data={upsStore.events} />
    <EventsCard data={upsStore.events} />
    <AutomationCard />
    <UpsSettingsCard />
    <DeviceSettingsCard />
    {#if status?.autoShutdownArmed}
      <div class="ups-notice">
        <Info size={17} />
        <span>Auto-shutdown armed: the server shuts down safely on low battery (threshold set in UPS Settings). NUT monitoring is active.</span>
      </div>
    {/if}
  </div>
</section>
