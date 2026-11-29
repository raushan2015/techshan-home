<script lang="ts">
  import { X } from '@lucide/svelte';
  import { PANEL_WIDGETS } from './registry-data';
  import { panelsStore } from './panels-store.svelte';

  let { onClose }: { onClose: () => void } = $props();

  const categories = $derived([...new Set(PANEL_WIDGETS.map((widget) => widget.category))]);

  function pick(widgetId: string) {
    panelsStore.addWidget(widgetId);
    onClose();
  }
</script>

<div
  class="pnl-picker-backdrop"
  role="presentation"
  onclick={onClose}
  onkeydown={(event) => { if (event.key === 'Escape') onClose(); }}
>
  <div
    class="pnl-picker"
    role="dialog"
    aria-label="Add widget"
    tabindex="-1"
    onclick={(event) => event.stopPropagation()}
    onkeydown={(event) => event.stopPropagation()}
  >
    <div class="pnl-picker-head">
      <h2>Add widget</h2>
      <button type="button" class="pnl-tool" aria-label="Close widget picker" onclick={onClose}><X size={18} /></button>
    </div>
    {#each categories as category}
      <h3>{category}</h3>
      <div class="pnl-picker-grid">
        {#each PANEL_WIDGETS.filter((widget) => widget.category === category) as widget (widget.id)}
          <button type="button" class="pnl-picker-item" onclick={() => pick(widget.id)}>
            <span>{widget.title}</span>
            <small>Width {widget.defaultSpan}/12</small>
          </button>
        {/each}
      </div>
    {/each}
  </div>
</div>
