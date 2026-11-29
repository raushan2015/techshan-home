<script lang="ts">
  import { ChevronLeft, ChevronRight, Scaling, X } from '@lucide/svelte';
  import type { LayoutItem } from '@techshan/contracts/dashboard';
  import { registryEntry } from './registry';
  import { DEFAULT_TILE_ROW_SPAN, rowSpanForHeight, spanLabel } from './layout-helpers';
  import { panelsStore } from './panels-store.svelte';

  let { item, index, count }: { item: LayoutItem; index: number; count: number } = $props();

  const entry = $derived(registryEntry(item.widgetId));
  const editing = $derived(panelsStore.editing);

  // Masonry packing: the tile spans as many of the grid's small rows as
  // its content actually needs, measured live — cards grow and shrink
  // (news loads, clocks tick, the edit bar appears) and the span must
  // follow so tiles pack tightly without dead gaps. Nothing about the
  // height is persisted; the layout document keeps width spans only.
  let innerEl = $state<HTMLDivElement | null>(null);
  let rowSpan = $state(DEFAULT_TILE_ROW_SPAN);

  $effect(() => {
    const el = innerEl;
    if (!el) return;
    const update = () => {
      rowSpan = rowSpanForHeight(el.getBoundingClientRect().height);
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    update();
    return () => observer.disconnect();
  });
</script>

{#if entry}
  <div class="pnl-tile pnl-span-{item.span}" class:pnl-editing={editing} style="grid-row-end: span {rowSpan}">
    <div class="pnl-tile-inner" bind:this={innerEl}>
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
  </div>
{/if}
