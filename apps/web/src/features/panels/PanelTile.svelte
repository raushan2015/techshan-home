<script lang="ts">
  import { ChevronLeft, ChevronRight, Scaling, X } from '@lucide/svelte';
  import type { LayoutItem } from '@techshan/contracts/dashboard';
  import { registryEntry } from './registry';
  import { spanLabel } from './layout-helpers';
  import { panelsStore } from './panels-store.svelte';

  let { item, index, count }: { item: LayoutItem; index: number; count: number } = $props();

  const entry = $derived(registryEntry(item.widgetId));
  const editing = $derived(panelsStore.editing);
</script>

{#if entry}
  <div class="pnl-tile pnl-span-{item.span}" class:pnl-editing={editing}>
    {#if editing}
      <div class="pnl-tile-bar">
        <span class="pnl-tile-name">{entry.title}</span>
        <span class="pnl-tile-actions">
          <button type="button" class="pnl-tool" aria-label={`Move ${entry.title} earlier`} title="Move earlier"
            disabled={index === 0} onclick={() => panelsStore.moveWidget(item.instanceId, -1)}>
            <ChevronLeft size={18} />
          </button>
          <button type="button" class="pnl-tool" aria-label={`Move ${entry.title} later`} title="Move later"
            disabled={index >= count - 1} onclick={() => panelsStore.moveWidget(item.instanceId, 1)}>
            <ChevronRight size={18} />
          </button>
          <button type="button" class="pnl-tool pnl-tool-wide" aria-label={`Change width of ${entry.title}`} title="Change width"
            onclick={() => panelsStore.cycleWidgetSpan(item.instanceId)}>
            <Scaling size={16} /> {spanLabel(item.span)} · {item.span}/12
          </button>
          <button type="button" class="pnl-tool pnl-tool-danger" aria-label={`Remove ${entry.title}`} title="Remove widget"
            onclick={() => panelsStore.removeWidget(item.instanceId)}>
            <X size={18} />
          </button>
        </span>
      </div>
    {/if}
    <div class="pnl-tile-body">
      <entry.component />
    </div>
  </div>
{/if}
