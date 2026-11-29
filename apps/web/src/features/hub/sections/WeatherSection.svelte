<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowUpRight, MapPin, Navigation, Search, ShieldCheck, Thermometer } from '@lucide/svelte';
  import type { DashboardStatus, WeatherLocation, WeatherSettings, WeatherSnapshot } from '../../../services/dashboard';
  import { loadDashboardStatus, loadWeatherSettings, saveWeatherSettings as saveSettings, searchWeatherLocations } from '../../../services/dashboard';

  let {
    status = $bindable<DashboardStatus>(),
    weather = $bindable<WeatherSnapshot>(),
  }: { status: DashboardStatus; weather: WeatherSnapshot } = $props();

  type TemperatureUnit = WeatherSettings['temperatureUnit'];
  let locationQuery = $state('');
  let unit = $state<TemperatureUnit>('celsius');
  let locations = $state<WeatherLocation[]>([]);
  let searching = $state(false);
  let saving = $state(false);
  let errorMessage = $state('');
  let successMessage = $state('');

  onMount(async () => {
    try {
      const settings = await loadWeatherSettings();
      if (settings) {
        locationQuery = settings.location.label;
        unit = settings.temperatureUnit;
      }
    } catch {
      errorMessage = 'Could not load weather settings.';
    }
  });

  async function searchLocations() {
    errorMessage = '';
    successMessage = '';
    if (locationQuery.trim().length < 2) {
      errorMessage = 'Enter a city or postal code to search.';
      return;
    }
    searching = true;
    try {
      locations = await searchWeatherLocations(locationQuery);
      if (locations.length === 0) errorMessage = 'No matching locations found.';
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Location search failed.';
    } finally {
      searching = false;
    }
  }

  async function saveLocation(location: WeatherLocation) {
    errorMessage = '';
    successMessage = '';
    saving = true;
    try {
      const settings: WeatherSettings = { location, temperatureUnit: unit };
      weather = await saveSettings(settings);
      status = await loadDashboardStatus();
      locationQuery = location.label;
      locations = [];
      successMessage = weather.current ? 'Forecast connected and refreshed.' : 'Location saved. The forecast will appear when the provider responds.';
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Could not save this location.';
    } finally {
      saving = false;
    }
  }

  async function useCurrentLocation() {
    errorMessage = '';
    successMessage = '';
    if (!navigator.geolocation) {
      errorMessage = 'This browser does not support location access.';
      return;
    }

    saving = true;
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          maximumAge: 300_000,
          timeout: 15_000,
        });
      });
      const { latitude, longitude } = position.coords;
      let locationLabel = 'Current location';
      try {
        const reverseUrl = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
        reverseUrl.searchParams.set('latitude', String(latitude));
        reverseUrl.searchParams.set('longitude', String(longitude));
        reverseUrl.searchParams.set('localityLanguage', navigator.language.split('-')[0] || 'en');
        const response = await fetch(reverseUrl, { signal: AbortSignal.timeout(8000) });
        if (response.ok) {
          const place = await response.json() as {
            city?: string;
            locality?: string;
            principalSubdivision?: string;
            countryName?: string;
          };
          const city = place.city || place.locality;
          if (city) locationLabel = [city, place.principalSubdivision, place.countryName].filter(Boolean).join(', ');
        }
      } catch {
        // Keep the precise coordinates and forecast even when the city lookup is unavailable.
      }
      await saveLocation({
        label: locationLabel,
        latitude,
        longitude,
      });
    } catch (error) {
      errorMessage = error instanceof GeolocationPositionError
        ? error.code === error.PERMISSION_DENIED ? 'Location access was denied. You can search for a city instead.' : 'Could not read this device location.'
        : error instanceof Error ? error.message : 'Could not set the current location.';
    } finally {
      saving = false;
    }
  }
</script>

<section class="weather-settings-section" aria-labelledby="weather-settings-title">
  <div class="panel-section-label" id="weather-settings-title">SHARED WEATHER</div>
  <p class="weather-setting-description">Choose a place or use this device's location. The selection is shared across your dashboard displays.</p>
  <label class="field-label" for="weather-location">Location</label>
  <div class="location-search-row">
    <input id="weather-location" bind:value={locationQuery} placeholder="City or postal code" autocomplete="off" />
    <button class="search-location-button" type="button" onclick={searchLocations} disabled={searching || saving} aria-label="Search locations"><Search size={17} />{searching ? 'Searching' : 'Search'}</button>
  </div>
  {#if locations.length}
    <div class="location-results" aria-label="Location results">
      {#each locations as location}
        <button class="location-result" type="button" onclick={() => saveLocation(location)} disabled={saving}>
          <MapPin size={16} /><span>{location.label}</span><ArrowUpRight size={14} />
        </button>
      {/each}
    </div>
  {/if}
  <button class="current-location-button" type="button" onclick={useCurrentLocation} disabled={saving}>
    <Navigation size={16} />{saving ? 'Updating forecast...' : "Use this device's current location"}
  </button>
  <label class="field-label unit-label" for="weather-unit"><Thermometer size={15} />Temperature units</label>
  <select id="weather-unit" bind:value={unit} onchange={() => { if (weather.location) void saveLocation(weather.location); else errorMessage = 'Choose a location first; temperature units apply to the shared forecast.'; }}>
    <option value="celsius">Celsius (°C)</option>
    <option value="fahrenheit">Fahrenheit (°F)</option>
  </select>
  {#if weather.location}<p class="selected-location">Current shared location: <strong>{weather.location.label}</strong></p>{/if}
  {#if errorMessage}<p class="settings-message error-message" role="alert">{errorMessage}</p>{/if}
  {#if successMessage}<p class="settings-message success-message" role="status">{successMessage}</p>{/if}
</section>

<div class="panel-note"><ShieldCheck size={18} /><p>Weather settings are stored on this server. Selected coordinates go to Open-Meteo for forecasts and to JMA for nearby observations in Japan. When you choose device location, your browser also sends its coordinates and request IP to BigDataCloud to look up the city name.</p></div>
