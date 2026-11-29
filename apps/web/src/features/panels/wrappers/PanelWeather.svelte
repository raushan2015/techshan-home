<script lang="ts">
  import { onMount } from 'svelte';
  import WeatherCard from '../../../components/WeatherCard.svelte';
  import {
    loadDashboardStatus,
    loadWeatherSnapshot,
    type DashboardStatus,
    type WeatherSnapshot,
  } from '../../../services/dashboard';

  let status = $state<DashboardStatus>({ weather: 'not-configured', calendar: 'not-configured', photos: 'not-configured', ups: 'not-configured' });
  let weather = $state<WeatherSnapshot>({
    state: 'not-configured', location: null, temperatureUnit: 'celsius', timezone: null,
    current: null, hourly: [], updatedAt: null,
  });

  onMount(() => {
    void loadDashboardStatus().then((next) => (status = next)).catch(() => undefined);
    void loadWeatherSnapshot().then((next) => (weather = next)).catch(() => undefined);
  });
</script>

<WeatherCard state={status.weather} {weather} />
