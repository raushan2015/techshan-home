<script lang="ts">
  import { onMount } from 'svelte';
  import EventsCard from '../../../components/EventsCard.svelte';
  import {
    loadCalendarEvents,
    loadDashboardStatus,
    type CalendarEventsSnapshot,
    type DashboardStatus,
  } from '../../../services/dashboard';
  import { panelNav } from '../nav';

  let status = $state<DashboardStatus>({ weather: 'not-configured', calendar: 'not-configured', photos: 'not-configured', ups: 'not-configured' });
  let calendarEvents = $state<CalendarEventsSnapshot>({ state: 'not-configured', events: [], lastSyncedAt: null });

  onMount(() => {
    void loadDashboardStatus().then((next) => (status = next)).catch(() => undefined);
    void loadCalendarEvents().then((next) => (calendarEvents = next)).catch(() => undefined);
  });
</script>

<EventsCard state={status.calendar} events={calendarEvents.events} onOpenSettings={() => panelNav.openSettings('calendar')} />
