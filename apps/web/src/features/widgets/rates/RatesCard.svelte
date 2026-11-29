<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowLeftRight } from '@lucide/svelte';
  import { loadRates, type ExchangeRates } from '../../../services/widgets-api';

  let data = $state<ExchangeRates | null>(null);
  let failed = $state(false);

  onMount(() => {
    const load = async () => {
      try {
        data = await loadRates();
        failed = false;
      } catch {
        failed = true;
      }
    };
    void load();
    const timer = window.setInterval(load, 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  });

  /** Rates arrive per ¥1; present them per ¥100 so NPR reads naturally. */
  function per100(rate: number | null, digits = 2): string {
    if (rate === null) return '—';
    return (rate * 100).toFixed(digits);
  }

  function per1(rate: number | null): string {
    if (rate === null) return '—';
    return rate.toFixed(4);
  }

  const dateLine = $derived(
    data?.date
      ? new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${data.date}T00:00:00`))
      : '',
  );
</script>

<article class="wdg-card" aria-label="Exchange rates">
  <h2><ArrowLeftRight size={17} /> Exchange rates</h2>
  {#if data?.state === 'ready'}
    <p class="wdg-sub">What ¥100 is worth · ECB reference rates{dateLine ? ` · ${dateLine}` : ''}</p>
    <div class="wdg-rate-hero">
      <span class="wdg-rate-pair">¥100 → NPR</span>
      <strong>{per100(data.rates.NPR)}</strong>
      <span class="wdg-rate-per1">¥1 = {per1(data.rates.NPR)} NPR</span>
    </div>
    <div class="wdg-kv">
      <div><span>¥100 → USD</span><b>{per100(data.rates.USD)}</b></div>
      <div><span>¥100 → EUR</span><b>{per100(data.rates.EUR)}</b></div>
    </div>
  {:else}
    <p class="wdg-sub">Japanese yen against the rupee, dollar and euro</p>
    <p class="wdg-empty">{failed || data?.state === 'unavailable' ? 'Exchange rates are temporarily unavailable.' : 'Loading…'}</p>
  {/if}
</article>
