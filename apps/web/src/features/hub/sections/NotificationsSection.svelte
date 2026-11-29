<script lang="ts">
  import { onMount } from 'svelte';
  import NotificationInbox from '../../notifications/NotificationInbox.svelte';
  import { notificationsStore } from '../../notifications/notifications-store.svelte';

  // The hub shows the same inbox as the top-bar bell; refresh on entry so
  // the list is current even between the store's 15 s polls.
  onMount(() => {
    void notificationsStore.refresh();
  });
</script>

<section class="hub-notifications" aria-label="Notifications">
  <p class="hub-section-blurb">Alerts from the UPS and anything pushed in through webhooks land in this inbox — the same list as the bell in the top bar.</p>
  <div class="hub-inbox">
    <NotificationInbox />
  </div>
</section>
