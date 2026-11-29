<script lang="ts">
  import { onMount } from 'svelte';
  import { StickyNote } from '@lucide/svelte';
  import { planner } from '../planner.svelte';
  import { formatTimeOfDay } from '../format';

  let draft = $state('');
  let syncedText = $state('');
  let saving = $state(false);

  onMount(() => void planner.load());

  // Adopt the server text when it first loads (or changes elsewhere),
  // but never clobber text the user is actively typing.
  $effect(() => {
    const serverText = planner.state?.note.text;
    if (serverText === undefined) return;
    if (draft === syncedText) {
      draft = serverText;
      syncedText = serverText;
    }
  });

  const dirty = $derived(draft !== syncedText);
  const updatedAt = $derived(planner.state?.note.updatedAt ?? null);

  async function save() {
    if (!dirty || saving) return;
    saving = true;
    await planner.setNote(draft);
    syncedText = draft;
    saving = false;
  }
</script>

<article class="wdg-card" aria-label="Sticky note">
  <h2><StickyNote size={17} /> Note</h2>
  <p class="wdg-sub">
    One shared note for the house
    {#if updatedAt}· edited {formatTimeOfDay(updatedAt)}{/if}
  </p>

  <textarea
    class="wdg-note"
    rows="5"
    maxlength="4000"
    placeholder="Leave a note for the house…"
    bind:value={draft}
    onblur={save}
    aria-label="Shared note"
  ></textarea>

  <div class="wdg-btn-row">
    <button class="wdg-btn" onclick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : dirty ? 'Save note' : 'Saved'}</button>
  </div>
</article>
