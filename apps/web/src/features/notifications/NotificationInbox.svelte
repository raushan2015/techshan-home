<script lang="ts">
  import { BellOff, CheckCheck, Trash2 } from '@lucide/svelte';
  import { notificationsStore } from './notifications-store.svelte';
  import './notifications.css';

  let confirmingClear = $state(false);

  /** "just now", "5m ago", "2h ago", or a date for older items. */
  function timeAgo(iso: string): string {
    const then = new Date(iso).getTime();
    const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
    if (seconds < 45) return 'just now';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  async function onClear() {
    if (!confirmingClear) {
      confirmingClear = true;
      return;
    }
    confirmingClear = false;
    await notificationsStore.clear();
  }
</script>

<div class="notification-popover glass-card" role="dialog" aria-label="Notifications">
  <div class="notification-popover-head">
    <strong>Notifications</strong>
    <div class="notification-popover-actions">
      <button type="button" class="notification-action" onclick={() => void notificationsStore.markAllRead()} disabled={notificationsStore.unreadCount === 0} title="Mark all as read">
        <CheckCheck size={14} /> Mark all read
      </button>
      {#if confirmingClear}
        <button type="button" class="notification-action danger" onclick={() => void onClear()} title="Confirm clearing every notification">
          <Trash2 size={14} /> Confirm clear
        </button>
      {:else}
        <button type="button" class="notification-action" onclick={() => void onClear()} disabled={notificationsStore.items.length === 0} title="Clear all notifications">
          <Trash2 size={14} /> Clear
        </button>
      {/if}
    </div>
  </div>

  {#if notificationsStore.error}
    <p class="notification-error" role="alert">{notificationsStore.error}</p>
  {/if}

  {#if notificationsStore.items.length === 0}
    <div class="notification-empty">
      <BellOff size={22} />
      <p><strong>Nothing here yet</strong><small>Alerts from the UPS and anything pushed by webhooks will land in this inbox.</small></p>
    </div>
  {:else}
    <ul class="notification-list">
      {#each notificationsStore.items as item (item.id)}
        <li>
          <button
            type="button"
            class="notification-item"
            class:unread={!item.read}
            class:alert={item.level === 'alert'}
            onclick={() => { if (!item.read) void notificationsStore.markRead(item.id); }}
            title={item.read ? item.title : 'Mark as read'}
          >
            <span class="notification-dot" aria-hidden="true"></span>
            <span class="notification-text">
              <span class="notification-title-row">
                <span class="notification-source">{item.source}</span>
                <span class="notification-title">{item.title}</span>
              </span>
              {#if item.body}<span class="notification-body">{item.body}</span>{/if}
              <span class="notification-time">{timeAgo(item.time)}</span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
