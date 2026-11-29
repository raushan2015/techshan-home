<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowLeft, Check, Pencil, Plus, Trash2 } from '@lucide/svelte';
  import { panelsStore } from './panels-store.svelte';
  import PanelTile from './PanelTile.svelte';
  import WidgetPicker from './WidgetPicker.svelte';
  import { MAX_PAGES } from './layout-helpers';
  import './panels.css';

  // `embedded` renders the page inside the Settings Hub: the back
  // button and title are hidden (the hub supplies the chrome) but the
  // Edit/Done actions stay — the layout editor lives in this head row.
  let { onBack, embedded = false }: { onBack?: () => void; embedded?: boolean } = $props();

  let pickerOpen = $state(false);
  let renameDraft = $state<string | null>(null);

  onMount(() => {
    void panelsStore.load();
  });

  const doc = $derived(panelsStore.doc);
  const page = $derived(panelsStore.activePage);
  const editing = $derived(panelsStore.editing);

  function startRename() {
    if (page) renameDraft = page.name;
  }

  function commitRename() {
    if (renameDraft !== null) panelsStore.renameActivePage(renameDraft);
    renameDraft = null;
  }

  function deletePage() {
    if (!page) return;
    if (window.confirm(`Delete the panel page "${page.name}"? This takes effect when you press Done.`)) {
      panelsStore.deleteActivePage();
    }
  }
</script>

<section class="pnl-panel" aria-label="Panels">
  <div class="pnl-page-head">
    {#if !embedded}
      <button class="pnl-back" onclick={onBack}><ArrowLeft size={15} /> Home</button>
      <h1>Panels</h1>
      <span class="pnl-pill">Custom pages</span>
    {/if}
    <span class="pnl-head-spacer"></span>
    {#if editing}
      <button class="pnl-action pnl-action-primary" onclick={() => void panelsStore.done()}><Check size={16} /> Done</button>
    {:else}
      <button class="pnl-action" onclick={() => panelsStore.startEditing()}><Pencil size={16} /> Edit</button>
    {/if}
  </div>

  {#if panelsStore.loadError}
    <p class="pnl-error">{panelsStore.loadError}</p>
  {:else if !doc || !page}
    <p class="pnl-empty">Loading your panels…</p>
  {:else}
    <div class="pnl-switcher" role="tablist" aria-label="Panel pages">
      {#each doc.pages as entry (entry.id)}
        <button
          type="button"
          role="tab"
          aria-selected={entry.id === page.id}
          class="pnl-tab"
          class:pnl-tab-active={entry.id === page.id}
          onclick={() => panelsStore.openPage(entry.id)}
        >{entry.name}</button>
      {/each}
      {#if editing && doc.pages.length < MAX_PAGES}
        <button type="button" class="pnl-tab pnl-tab-add" onclick={() => panelsStore.addPanelPage()}>
          <Plus size={15} /> Add page
        </button>
      {/if}
    </div>

    {#if editing}
      <div class="pnl-page-tools">
        {#if renameDraft !== null}
          <input
            class="pnl-rename"
            bind:value={renameDraft}
            maxlength="40"
            aria-label="Panel page name"
            onkeydown={(event) => { if (event.key === 'Enter') commitRename(); if (event.key === 'Escape') renameDraft = null; }}
          />
          <button type="button" class="pnl-action" onclick={commitRename}><Check size={15} /> Save name</button>
        {:else}
          <button type="button" class="pnl-action" onclick={startRename}><Pencil size={15} /> Rename page</button>
        {/if}
        {#if doc.pages.length > 1}
          <button type="button" class="pnl-action pnl-action-danger" onclick={deletePage}><Trash2 size={15} /> Delete page</button>
        {/if}
        <button type="button" class="pnl-action" onclick={() => (pickerOpen = true)}><Plus size={15} /> Add widget</button>
      </div>
    {/if}

    {#if page.items.length === 0}
      <p class="pnl-empty">
        This panel is empty.
        {#if editing}Use "Add widget" to fill it.{:else}Press Edit to add widgets.{/if}
      </p>
    {:else}
      <div class="pnl-grid">
        {#each page.items as item, index (item.instanceId)}
          <PanelTile {item} {index} count={page.items.length} />
        {/each}
      </div>
    {/if}
  {/if}

  {#if pickerOpen}
    <WidgetPicker onClose={() => (pickerOpen = false)} />
  {/if}
</section>
