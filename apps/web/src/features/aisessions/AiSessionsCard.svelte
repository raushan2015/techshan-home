<script lang="ts">
  import { onMount } from 'svelte';
  import { Bot, ChevronDown, ChevronRight } from '@lucide/svelte';
  import { loadAiPaneTail, loadAiSessions, type AiSessions } from '../../services/ai-api';
  import { timeAgo } from '../widgets/format';
  import '../../features/widgets/widgets.css';

  let data = $state<AiSessions | null>(null);
  let failed = $state(false);
  let expanded = $state<string | null>(null);
  let tailLines = $state<string[]>([]);
  let tailLoading = $state(false);

  async function refresh() {
    try {
      data = await loadAiSessions();
      failed = false;
    } catch {
      failed = true;
    }
  }

  async function loadTail(session: string) {
    tailLoading = true;
    try {
      const tail = await loadAiPaneTail(session);
      tailLines = tail.state === 'ready' ? tail.lines : [];
    } catch {
      tailLines = [];
    } finally {
      tailLoading = false;
    }
  }

  function toggle(session: string) {
    if (expanded === session) {
      expanded = null;
      tailLines = [];
    } else {
      expanded = session;
      void loadTail(session);
    }
  }

  onMount(() => {
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
      if (expanded) void loadTail(expanded);
    }, 5000);
    return () => window.clearInterval(timer);
  });
</script>

<article class="wdg-card" aria-label="AI sessions">
  <h2><Bot size={17} /> AI sessions</h2>
  <p class="wdg-sub">Live tmux sessions on the server — AI CLIs and work shells</p>

  {#if data?.state === 'ready' && data.sessions.length > 0}
    <ul class="wdg-session-list">
      {#each data.sessions as session (session.name)}
        <li>
          <button class="wdg-session-head" onclick={() => toggle(session.name)} aria-expanded={expanded === session.name}>
            <span class="wdg-live-dot" class:on={session.attached} title={session.attached ? 'Attached' : 'Detached'}></span>
            <b>{session.name}</b>
            <span class="wdg-session-cmds">
              {[...new Set(session.panes.map((pane) => pane.command).filter(Boolean))].join(', ') || '—'}
            </span>
            <span class="wdg-session-meta">
              {session.windowCount} win{#if session.lastActivityAt} · {timeAgo(session.lastActivityAt)}{/if}
            </span>
            {#if expanded === session.name}<ChevronDown size={15} />{:else}<ChevronRight size={15} />{/if}
          </button>
          {#if expanded === session.name}
            <pre class="wdg-pane-tail">{tailLoading && tailLines.length === 0 ? 'Loading…' : tailLines.join('\n') || 'No output captured.'}</pre>
          {/if}
        </li>
      {/each}
    </ul>
  {:else if data?.state === 'ready'}
    <p class="wdg-empty">No tmux sessions are running on the server right now.</p>
  {:else}
    <p class="wdg-empty">
      {failed || data?.state === 'unavailable'
        ? 'Sessions are unavailable — the host tmux socket may not be reachable from the app.'
        : 'Loading…'}
    </p>
  {/if}
</article>
