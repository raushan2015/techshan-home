<script lang="ts">
  import { onMount } from 'svelte';
  import { Type } from '@lucide/svelte';
  import { fuzzyTime } from './word-clock';

  let now = $state(new Date());

  onMount(() => {
    const timer = window.setInterval(() => (now = new Date()), 10_000);
    return () => window.clearInterval(timer);
  });

  const sentence = $derived(fuzzyTime(now));
  const dateLine = $derived(
    new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now),
  );
</script>

<article class="wdg-card wdg-wordclock" aria-label="Word clock">
  <h2><Type size={17} /> Word clock</h2>
  <p class="wdg-wordclock-text">{sentence}.</p>
  <p class="wdg-sub">{dateLine}</p>
</article>
