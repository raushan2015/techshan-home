<script lang="ts">
  import { onMount } from 'svelte';
  import { Images } from '@lucide/svelte';
  import type { DashboardStatus, ImmichStatus } from '../../../services/dashboard';
  import {
    disconnectImmich,
    loadDashboardStatus,
    loadImmichStatus,
    saveImmichAlbumSelection,
    saveImmichSettings,
    testImmichConnection,
  } from '../../../services/dashboard';

  let { status = $bindable<DashboardStatus>() }: { status: DashboardStatus } = $props();

  let immich = $state<ImmichStatus>({ configured: false, connected: false, serverUrl: '', apiKeyHint: null, albums: [], selectedAlbumIds: [], photoCount: 0, refreshedAt: null, lastError: null });
  let immichServerUrl = $state('');
  let immichApiKey = $state('');
  let selectedImmichAlbums = $state<string[]>([]);
  let immichSaving = $state(false);
  let immichError = $state('');
  let immichMessage = $state('');

  onMount(async () => {
    try {
      immich = await loadImmichStatus();
      immichServerUrl = immich.serverUrl;
      selectedImmichAlbums = immich.selectedAlbumIds;
    } catch {
      immichError = 'Could not load Immich status.';
    }
  });

  async function saveImmichConnection(test = true) {
    immichSaving = true; immichError = ''; immichMessage = '';
    try {
      immich = await saveImmichSettings({ serverUrl: immichServerUrl, apiKey: immichApiKey || undefined });
      immichApiKey = '';
      selectedImmichAlbums = immich.selectedAlbumIds;
      immichMessage = test ? `Connected to Immich. ${immich.albums.length} albums found.` : 'Immich settings saved securely.';
      status = await loadDashboardStatus();
      window.dispatchEvent(new Event('immich-updated'));
    } catch (error) { immichError = error instanceof Error ? error.message : 'Could not save Immich settings.'; }
    finally { immichSaving = false; }
  }

  async function testImmich() {
    if (immichApiKey || immichServerUrl !== immich.serverUrl) return saveImmichConnection();
    immichSaving = true; immichError = ''; immichMessage = '';
    try { immich = await testImmichConnection(); selectedImmichAlbums = immich.selectedAlbumIds; immichMessage = `Connected to Immich. ${immich.albums.length} albums found.`; status = await loadDashboardStatus(); window.dispatchEvent(new Event('immich-updated')); }
    catch (error) { immichError = error instanceof Error ? error.message : 'Could not connect to Immich.'; }
    finally { immichSaving = false; }
  }

  async function saveImmichAlbums() {
    immichSaving = true; immichError = ''; immichMessage = '';
    try { immich = await saveImmichAlbumSelection(selectedImmichAlbums); immichMessage = `${immich.photoCount} photos ready for the slideshow.`; status = await loadDashboardStatus(); window.dispatchEvent(new Event('immich-updated')); }
    catch (error) { immichError = error instanceof Error ? error.message : 'Could not save album selection.'; }
    finally { immichSaving = false; }
  }

  async function removeImmich() {
    immichSaving = true; immichError = ''; immichMessage = '';
    try { immich = await disconnectImmich(); immichServerUrl = ''; immichApiKey = ''; selectedImmichAlbums = []; immichMessage = 'Immich disconnected.'; status = await loadDashboardStatus(); window.dispatchEvent(new Event('immich-updated')); }
    catch (error) { immichError = error instanceof Error ? error.message : 'Could not disconnect Immich.'; }
    finally { immichSaving = false; }
  }
</script>

<section class="immich-settings-section" aria-labelledby="immich-settings-title">
  <div class="panel-section-label" id="immich-settings-title"><Images size={15} /> IMMICH PHOTOS</div>
  <p class="weather-setting-description">Connect your Immich server and choose albums for the shared slideshow. The API key is encrypted on this server and never sent back to the browser.</p>
  <label class="field-label" for="immich-server-url">Immich server URL</label>
  <input class="oauth-field" id="immich-server-url" bind:value={immichServerUrl} placeholder="http://immich.local:2283" spellcheck="false" autocomplete="url" />
  <label class="field-label oauth-label" for="immich-api-key">API key</label>
  <input class="oauth-field" id="immich-api-key" type="password" bind:value={immichApiKey} placeholder={immich.apiKeyHint ? `Saved securely (${immich.apiKeyHint}); leave blank to keep it` : 'Immich API key'} autocomplete="new-password" />
  <p class="calendar-setup-hint">Create a read-only API key in Immich with album and asset read access. Use this dashboard only on a trusted local network until sign-in is enabled.</p>
  <div class="calendar-actions">
    <button class="calendar-action-button" type="button" onclick={() => saveImmichConnection(false)} disabled={immichSaving}>{immichSaving ? 'Saving...' : 'Save settings'}</button>
    <button class="calendar-action-button" type="button" onclick={testImmich} disabled={immichSaving || !immichServerUrl.trim()}>{immichSaving ? 'Checking...' : 'Test connection'}</button>
    {#if immich.configured}<button class="calendar-disconnect-button" type="button" onclick={removeImmich} disabled={immichSaving}>Disconnect</button>{/if}
  </div>
  {#if immich.connected}
    <div class="immich-albums">
      <p class="field-label">Albums for the slideshow</p>
      {#if immich.albums.length}
        {#each immich.albums as album (album.id)}
          <label class="calendar-choice"><input type="checkbox" value={album.id} bind:group={selectedImmichAlbums} /><span><strong>{album.name}</strong><small>{album.assetCount} items</small></span></label>
        {/each}
        <button class="calendar-action-button immich-album-save" type="button" onclick={saveImmichAlbums} disabled={immichSaving}>{immichSaving ? 'Saving...' : 'Save selected albums'}</button>
      {:else}<p class="calendar-setup-hint">No albums are available for this API key.</p>{/if}
    </div>
    {#if immich.refreshedAt}<p class="selected-location">{immich.photoCount} photos · refreshed {new Date(immich.refreshedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>{/if}
  {/if}
  {#if immichError || immich.lastError}<p class="settings-message error-message" role="alert">{immichError || immich.lastError}</p>{/if}
  {#if immichMessage}<p class="settings-message success-message" role="status">{immichMessage}</p>{/if}
</section>
