<script lang="ts">
  import { onMount } from 'svelte';
  import { Newspaper, Save } from '@lucide/svelte';
  import { loadNews, type WidgetNews } from '../../../services/widgets-api';
  import { planner } from '../planner.svelte';
  import { timeAgo } from '../format';

  let data = $state<WidgetNews | null>(null);
  let failed = $state(false);
  let tab = $state<'headlines' | 'hackernews'>('headlines');
  let feedDraft = $state('');
  let feedDirty = $state(false);

  async function load() {
    try {
      data = await loadNews();
      failed = false;
      if (!feedDirty && data) feedDraft = data.feedUrl;
    } catch {
      failed = true;
    }
  }

  onMount(() => {
    void planner.load();
    void load();
    const timer = window.setInterval(load, 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  });

  const items = $derived(tab === 'headlines' ? (data?.items ?? []) : (data?.hackerNews ?? []));

  async function saveFeed() {
    if (!planner.state) return;
    const url = feedDraft.trim();
    if (!url) return;
    await planner.setPrefs({ ...planner.state.prefs, newsFeedUrl: url });
    feedDirty = false;
    data = null;
    void load();
  }
</script>

<article class="wdg-card" aria-label="News headlines">
  <h2><Newspaper size={17} /> Headlines</h2>
  <p class="wdg-sub">
    {#if tab === 'headlines'}{data?.items[0]?.source ?? 'Your feed'}{:else}Hacker News front page{/if}
    {#if data?.updatedAt}· updated {timeAgo(data.updatedAt)}{/if}
  </p>

  <div class="wdg-mode-chips" role="tablist" aria-label="News source">
    <button class="wdg-chip" class:active={tab === 'headlines'} role="tab" aria-selected={tab === 'headlines'} onclick={() => (tab = 'headlines')}>Headlines</button>
    <button class="wdg-chip" class:active={tab === 'hackernews'} role="tab" aria-selected={tab === 'hackernews'} onclick={() => (tab = 'hackernews')}>Hacker News</button>
  </div>

  {#if data === null && !failed}
    <p class="wdg-empty">Loading headlines…</p>
  {:else if items.length === 0}
    <p class="wdg-empty">{tab === 'headlines' ? 'The feed is temporarily unavailable.' : 'No stories right now.'}</p>
  {:else}
    <ul class="wdg-news-list">
      {#each items as item (item.link)}
        <li>
          <a href={item.link} target="_blank" rel="noreferrer">{item.title}</a>
          <span>{item.source ?? ''}{item.publishedAt ? ` · ${timeAgo(item.publishedAt)}` : ''}</span>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="wdg-feed-edit">
    <input
      class="wdg-input"
      type="url"
      placeholder="RSS or Atom feed URL"
      bind:value={feedDraft}
      oninput={() => (feedDirty = true)}
      aria-label="News feed URL"
    />
    <button class="wdg-btn small" onclick={saveFeed} disabled={!feedDirty || !feedDraft.trim()}><Save size={14} /> Feed</button>
  </div>
</article>
