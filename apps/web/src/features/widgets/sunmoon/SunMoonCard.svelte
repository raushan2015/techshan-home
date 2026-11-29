<script lang="ts">
  import { onMount } from 'svelte';
  import { Sunrise } from '@lucide/svelte';
  import type { WeatherLocation } from '@techshan/contracts/dashboard';
  import { moonPhase, sunTimesForDate } from './sun-moon';

  let { location }: { location: WeatherLocation | null } = $props();

  let now = $state(new Date());

  onMount(() => {
    const timer = window.setInterval(() => (now = new Date()), 60_000);
    return () => window.clearInterval(timer);
  });

  const timezone = $derived(location?.timezone ?? undefined);

  function civilDate(tz: string | undefined, at: Date): { year: number; month: number; day: number } {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric',
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
    return { year: get('year'), month: get('month'), day: get('day') };
  }

  function formatTime(at: Date | null, tz: string | undefined): string {
    if (!at) return '—';
    return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(at);
  }

  function durationText(ms: number): string {
    const totalMinutes = Math.max(0, Math.round(ms / 60_000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  }

  const sun = $derived.by(() => {
    if (!location) return null;
    const today = civilDate(timezone, now);
    const todayTimes = sunTimesForDate(location.latitude, location.longitude, today.year, today.month, today.day);
    const tomorrowDate = new Date(Date.UTC(today.year, today.month - 1, today.day + 1));
    const tomorrowTimes = sunTimesForDate(
      location.latitude, location.longitude,
      tomorrowDate.getUTCFullYear(), tomorrowDate.getUTCMonth() + 1, tomorrowDate.getUTCDate(),
    );
    return { today: todayTimes, tomorrow: tomorrowTimes };
  });

  const daylight = $derived.by(() => {
    if (!sun) return null;
    const { sunrise, sunset } = sun.today;
    if (!sunrise || !sunset) return { headline: 'Polar day or night', detail: 'The sun does not cross the horizon today' };
    const dayLength = durationText(sunset.getTime() - sunrise.getTime());
    if (now < sunrise) {
      return { headline: `Sunrise in ${durationText(sunrise.getTime() - now.getTime())}`, detail: `Day length ${dayLength}` };
    }
    if (now < sunset) {
      return { headline: `${durationText(sunset.getTime() - now.getTime())} of daylight left`, detail: `Day length ${dayLength}` };
    }
    return {
      headline: sun.tomorrow.sunrise ? `Sunrise tomorrow at ${formatTime(sun.tomorrow.sunrise, timezone)}` : 'Night',
      detail: `Day length was ${dayLength}`,
    };
  });

  const moon = $derived(moonPhase(now));

  // Lit-disc path: outer semicircle + terminator ellipse (see sun-moon.ts).
  const moonPath = $derived.by(() => {
    const r = 30;
    const cx = 32;
    const cy = 32;
    const fraction = moon.ageDays / 29.53058867;
    const rx = Math.max(0.01, r * Math.abs(Math.cos(2 * Math.PI * fraction)));
    if (fraction <= 0.5) {
      const sweep = fraction < 0.25 ? 0 : 1;
      return `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${sweep} ${cx} ${cy - r} Z`;
    }
    const sweep = fraction < 0.75 ? 1 : 0;
    return `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${sweep} ${cx} ${cy - r} Z`;
  });
</script>

<article class="wdg-card" aria-label="Sun and moon">
  <h2><Sunrise size={17} /> Sun &amp; moon</h2>
  {#if !location}
    <p class="wdg-sub">Daylight and moon phase for your weather location</p>
    <p class="wdg-empty">Set your location in Settings to see sun &amp; moon times.</p>
  {:else}
    <p class="wdg-sub">{location.label}</p>
    <div class="wdg-sun-grid">
      <div class="wdg-sun-times">
        <div><span>Sunrise</span><b>{formatTime(sun?.today.sunrise ?? null, timezone)}</b></div>
        <div><span>Sunset</span><b>{formatTime(sun?.today.sunset ?? null, timezone)}</b></div>
        {#if daylight}
          <p class="wdg-daylight">{daylight.headline}</p>
          <p class="wdg-foot">{daylight.detail}</p>
        {/if}
      </div>
      <figure class="wdg-moon">
        <svg viewBox="0 0 64 64" role="img" aria-label={`Moon: ${moon.name}`}>
          <circle cx="32" cy="32" r="30" class="wdg-moon-dark" />
          {#if moon.illumination > 0.02}<path d={moonPath} class="wdg-moon-lit" />{/if}
        </svg>
        <figcaption>
          <b>{moon.name}</b>
          <span>{Math.round(moon.illumination * 100)}% lit</span>
        </figcaption>
      </figure>
    </div>
  {/if}
</article>
