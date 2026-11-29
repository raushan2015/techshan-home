<script lang="ts">
  import { onMount } from 'svelte';
  import { RadioTower } from '@lucide/svelte';
  import type { PushedValue } from '@techshan/contracts/dashboard';
  import { loadPushedValues } from '../../services/notifications-api';
  import './notifications.css';

  const REFRESH_INTERVAL_MS = 10_000;

  let values = $state<PushedValue[]>([]);
  let origin = $state('');

  onMount(() => {
    origin = window.location.origin;
    const refresh = () => {
      void loadPushedValues()
        .then((next) => (values = next.values))
        .catch(() => { /* keep the last known values */ });
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  });

  function updatedAgo(iso: string): string {
    const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (seconds < 10) return 'just now';
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.round(hours / 24)}d ago`;
  }

  const exampleCurl = $derived(
    `curl -X POST ${origin}/api/v1/hooks/value \\\n  -H 'content-type: application/json' \\\n  -d '{"key":"demo.value","value":42,"unit":"ms"}'`,
  );
</script>

<article class="sys-card" aria-label="Live values pushed by webhooks">
  <h2><RadioTower size={17} /> Live values</h2>
  <p class="sys-sub">Latest values pushed in by scripts and other machines through the webhook endpoint</p>
  {#if values.length === 0}
    <p class="live-values-empty">
      Nothing has been pushed yet. Any script can publish a value here:
      <code>{exampleCurl}</code>
    </p>
  {:else}
    <div class="live-values-grid">
      {#each values as value (value.key)}
        <div class="live-value-tile">
          <span class="lv-label">{value.label ?? value.key}</span>
          <span class="lv-value">{value.value}{#if value.unit}<small>{value.unit}</small>{/if}</span>
          <span class="lv-time">{updatedAgo(value.updatedAt)}</span>
        </div>
      {/each}
    </div>
  {/if}
</article>
