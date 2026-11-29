<script lang="ts">
  import { onMount } from 'svelte';
  import type { DashboardStatus, GoogleCalendarStatus } from '../../../services/dashboard';
  import {
    beginGoogleCalendarConnection,
    disconnectGoogleCalendar,
    loadDashboardStatus,
    loadGoogleCalendarStatus,
    saveGoogleCalendarSelection,
    saveGoogleOAuthSettings,
  } from '../../../services/dashboard';

  let { status = $bindable<DashboardStatus>() }: { status: DashboardStatus } = $props();

  let googleCalendar = $state<GoogleCalendarStatus>({
    configured: false, connected: false, clientIdHint: null,
    redirectUri: 'http://127.0.0.1:3000/auth/google/callback', returnUrl: 'http://127.0.0.1:5173/',
    calendars: [], selectedCalendarIds: [], lastSyncedAt: null, lastError: null,
  });
  let selectedCalendarIds = $state<string[]>([]);
  let calendarSaving = $state(false);
  let calendarError = $state('');
  let calendarMessage = $state('');
  let connectingCalendar = $state(false);
  let savingOAuth = $state(false);
  let oauthClientId = $state('');
  let oauthClientSecret = $state('');
  let oauthRedirectUri = $state('http://127.0.0.1:3000/auth/google/callback');
  let oauthReturnUrl = $state('http://127.0.0.1:5173/');

  onMount(async () => {
    try {
      googleCalendar = await loadGoogleCalendarStatus();
      selectedCalendarIds = googleCalendar.selectedCalendarIds;
      oauthRedirectUri = googleCalendar.redirectUri;
      oauthReturnUrl = googleCalendar.returnUrl;
    } catch {
      calendarError = 'Could not load Google Calendar status.';
    }
  });

  async function saveOAuthSettings() {
    calendarError = '';
    calendarMessage = '';
    savingOAuth = true;
    try {
      googleCalendar = await saveGoogleOAuthSettings({
        clientId: oauthClientId.trim() || undefined,
        clientSecret: oauthClientSecret || undefined,
        redirectUri: oauthRedirectUri,
        returnUrl: oauthReturnUrl,
      });
      oauthClientId = '';
      oauthClientSecret = '';
      calendarMessage = 'Google OAuth settings saved securely. You can connect the account now.';
    } catch (error) {
      calendarError = error instanceof Error ? error.message : 'Could not save Google OAuth settings.';
    } finally {
      savingOAuth = false;
    }
  }

  async function connectCalendar() {
    calendarError = '';
    calendarMessage = '';
    connectingCalendar = true;
    try {
      window.location.assign(await beginGoogleCalendarConnection());
    } catch (error) {
      calendarError = error instanceof Error ? error.message : 'Could not start Google Calendar authorization.';
      connectingCalendar = false;
    }
  }

  async function saveCalendars() {
    calendarError = '';
    calendarMessage = '';
    calendarSaving = true;
    try {
      await saveGoogleCalendarSelection(selectedCalendarIds);
      googleCalendar = await loadGoogleCalendarStatus();
      status = await loadDashboardStatus();
      calendarMessage = 'Calendar selection saved. Events are refreshed every five minutes.';
    } catch (error) {
      calendarError = error instanceof Error ? error.message : 'Could not save selected calendars.';
    } finally {
      calendarSaving = false;
    }
  }

  async function disconnectCalendar() {
    calendarError = '';
    calendarMessage = '';
    calendarSaving = true;
    try {
      googleCalendar = await disconnectGoogleCalendar();
      selectedCalendarIds = [];
      status = await loadDashboardStatus();
      calendarMessage = 'Google Calendar has been disconnected.';
    } catch (error) {
      calendarError = error instanceof Error ? error.message : 'Could not disconnect Google Calendar.';
    } finally {
      calendarSaving = false;
    }
  }
</script>

<section class="calendar-settings-section" aria-labelledby="calendar-settings-title">
  <div class="panel-section-label" id="calendar-settings-title">GOOGLE CALENDAR</div>
  {#if googleCalendar.connected}
    <p class="weather-setting-description">Choose which calendars appear on every dashboard screen.</p>
    {#if googleCalendar.calendars.length}
      <div class="calendar-choices" aria-label="Available Google calendars">
        {#each googleCalendar.calendars as calendar (calendar.id)}
          <label class="calendar-choice">
            <input type="checkbox" value={calendar.id} bind:group={selectedCalendarIds} />
            <span><strong>{calendar.summary}</strong>{#if calendar.primary}<small>Primary calendar</small>{/if}</span>
          </label>
        {/each}
      </div>
      <div class="calendar-actions">
        <button class="calendar-action-button" type="button" onclick={saveCalendars} disabled={calendarSaving}>
          {calendarSaving ? 'Saving...' : 'Save selected calendars'}
        </button>
        <button class="calendar-disconnect-button" type="button" onclick={disconnectCalendar} disabled={calendarSaving}>Disconnect</button>
      </div>
    {:else}
      <p class="calendar-setup-hint">Google is connected, but no calendars were returned for this account.</p>
      <button class="calendar-disconnect-button" type="button" onclick={disconnectCalendar} disabled={calendarSaving}>Disconnect</button>
    {/if}
    {#if googleCalendar.lastSyncedAt}<p class="selected-location">Last calendar sync: <strong>{new Date(googleCalendar.lastSyncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</strong></p>{/if}
  {:else}
    <p class="weather-setting-description">Enter your Google OAuth web client details. The client secret is encrypted on this server and never sent back to the browser. Calendar and event access is read-only.</p>
    <label class="field-label" for="google-client-id">OAuth client ID</label>
    <input class="oauth-field" id="google-client-id" bind:value={oauthClientId} placeholder={googleCalendar.clientIdHint ?? '123...apps.googleusercontent.com'} autocomplete="off" />
    <label class="field-label oauth-label" for="google-client-secret">OAuth client secret</label>
    <input class="oauth-field" id="google-client-secret" type="password" bind:value={oauthClientSecret} placeholder={googleCalendar.configured ? 'Saved securely; leave blank to keep it' : 'Google Cloud client secret'} autocomplete="new-password" />
    <label class="field-label oauth-label" for="google-redirect-uri">Authorized redirect URI</label>
    <input class="oauth-field" id="google-redirect-uri" bind:value={oauthRedirectUri} spellcheck="false" />
    <label class="field-label oauth-label" for="google-return-url">Dashboard return URL</label>
    <input class="oauth-field" id="google-return-url" bind:value={oauthReturnUrl} spellcheck="false" />
    <p class="calendar-setup-hint">Add the exact redirect URI above to your Google Cloud OAuth client. Google Cloud project and consent-screen setup are still required.</p>
    <div class="calendar-actions">
      <button class="calendar-action-button" type="button" onclick={saveOAuthSettings} disabled={savingOAuth}>
        {savingOAuth ? 'Saving securely...' : 'Save OAuth settings'}
      </button>
      {#if googleCalendar.configured}
        <button class="calendar-action-button" type="button" onclick={connectCalendar} disabled={connectingCalendar || savingOAuth || Boolean(oauthClientId.trim() || oauthClientSecret) || oauthRedirectUri !== googleCalendar.redirectUri || oauthReturnUrl !== googleCalendar.returnUrl}>
          {connectingCalendar ? 'Opening Google...' : 'Connect Google Calendar'}
        </button>
      {/if}
    </div>
  {/if}
  {#if calendarError || googleCalendar.lastError}<p class="settings-message error-message" role="alert">{calendarError || googleCalendar.lastError}</p>{/if}
  {#if calendarMessage}<p class="settings-message success-message" role="status">{calendarMessage}</p>{/if}
</section>
