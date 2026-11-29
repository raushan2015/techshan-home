<script lang="ts">
  import { onMount } from 'svelte';
  import { Check, ListChecks, Plus, X } from '@lucide/svelte';
  import { planner } from '../planner.svelte';
  import type { ChecklistItem } from '../../../services/widgets-api';

  let draft = $state('');

  onMount(() => void planner.load());

  const items = $derived(planner.state?.checklist.items ?? []);
  const doneCount = $derived(items.filter((item) => item.done).length);

  function add() {
    const text = draft.trim();
    if (!text) return;
    const item: ChecklistItem = {
      id: `${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      text,
      done: false,
      createdAt: new Date().toISOString(),
    };
    draft = '';
    void planner.setChecklist([...items, item]);
  }

  function toggle(item: ChecklistItem) {
    void planner.setChecklist(items.map((entry) => (entry.id === item.id ? { ...entry, done: !entry.done } : entry)));
  }

  function remove(item: ChecklistItem) {
    void planner.setChecklist(items.filter((entry) => entry.id !== item.id));
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') add();
  }
</script>

<article class="wdg-card" aria-label="Daily checklist">
  <h2><ListChecks size={17} /> Daily checklist</h2>
  <p class="wdg-sub">
    Shared with every screen · checks reset each morning
    {#if items.length > 0}· {doneCount} of {items.length} done{/if}
  </p>

  {#if planner.state === null}
    <p class="wdg-foot">Loading…</p>
  {:else}
    <div class="wdg-add-row">
      <input
        class="wdg-input"
        type="text"
        maxlength="200"
        placeholder="Add a task for today…"
        bind:value={draft}
        onkeydown={onKeydown}
        aria-label="New checklist item"
      />
      <button class="wdg-btn small" onclick={add} disabled={!draft.trim()}><Plus size={15} /> Add</button>
    </div>

    {#if items.length === 0}
      <p class="wdg-empty">Nothing on the list yet today.</p>
    {:else}
      <ul class="wdg-checklist">
        {#each items as item (item.id)}
          <li class:done={item.done}>
            <button class="wdg-check" onclick={() => toggle(item)} aria-label={item.done ? 'Mark not done' : 'Mark done'}>
              {#if item.done}<Check size={14} />{/if}
            </button>
            <span class="wdg-check-text">{item.text}</span>
            <button class="wdg-icon-btn" onclick={() => remove(item)} aria-label={`Remove ${item.text}`}><X size={14} /></button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</article>
