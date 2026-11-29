<script lang="ts">
  import { onMount } from 'svelte';
  import { Wind } from '@lucide/svelte';
  import { loadAirQuality, type AirQuality } from '../../../services/widgets-api';
  import { aqiBand } from './aqi';
  import { timeAgo } from '../format';

  let data = $state<AirQuality | null>(null);
  let failed = $state(false);

  onMount(() => {
    const load = async () => {
      try {
        data = await loadAirQuality();
        failed = false;
      } catch {
        failed = true;
      }
    };
    void load();
    const timer = window.setInterval(load, 30 * 60 * 1000);
    return () => window.clearInterval(timer);
  });

  const band = $derived(data?.europeanAqi !== null && data?.europeanAqi !== undefined ? aqiBand(data.europeanAqi) : null);

  function value(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : String(Math.round(v));
  }
</script>

<article class="wdg-card" aria-label="Air quality">
  <h2><Wind size={17} /> Air quality</h2>
  {#if data?.state === 'not-configured'}
    <p class="wdg-sub">European AQI for your weather location</p>
    <p class="wdg-empty">Set your location in Settings to see air quality.</p>
  {:else if data?.state === 'ready'}
    <p class="wdg-sub">{data.location?.label ?? ''} · European AQI · updated {timeAgo(data.updatedAt)}</p>
    <div class="wdg-aqi-main">
      <strong class="wdg-aqi-number">{value(data.europeanAqi)}</strong>
      {#if band}<span class="wdg-aqi-band {band.tone}">{band.label}</span>{/if}
    </div>
    <div class="wdg-kv">
      <div><span>PM2.5</span><b>{value(data.pm25)} µg/m³</b></div>
      <div><span>PM10</span><b>{value(data.pm10)} µg/m³</b></div>
      <div><span>Ozone (O₃)</span><b>{value(data.ozone)} µg/m³</b></div>
      <div><span>Nitrogen dioxide (NO₂)</span><b>{value(data.nitrogenDioxide)} µg/m³</b></div>
    </div>
  {:else}
    <p class="wdg-sub">European AQI for your weather location</p>
    <p class="wdg-empty">{failed || data?.state === 'unavailable' ? 'Air quality is temporarily unavailable.' : 'Loading…'}</p>
  {/if}
</article>
