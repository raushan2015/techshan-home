<script lang="ts">
  import { onMount } from 'svelte';
  import SunMoonCard from '../../widgets/sunmoon/SunMoonCard.svelte';
  import { loadWeatherSnapshot, type WeatherSnapshot } from '../../../services/dashboard';

  let weather = $state<WeatherSnapshot | null>(null);

  onMount(() => {
    void loadWeatherSnapshot()
      .then((snapshot) => (weather = snapshot))
      .catch(() => undefined);
  });
</script>

<SunMoonCard location={weather?.location ?? null} />
