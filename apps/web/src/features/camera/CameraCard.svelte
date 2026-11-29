<script lang="ts">
  import { onMount } from 'svelte';
  import { Camera, Settings2, Trash2 } from '@lucide/svelte';
  import {
    cameraFrameUrl,
    clearCameraSettings,
    loadCameraSettings,
    saveCameraSettings,
    type CameraSettingsView,
  } from '../../services/camera-api';
  import { timeAgo } from '../widgets/format';
  import '../../features/widgets/widgets.css';

  let settings = $state<CameraSettingsView | null>(null);
  let error = $state('');
  let showForm = $state(false);
  let name = $state('');
  let sourceUrl = $state('');
  let saving = $state(false);

  let tick = $state(0);
  let frameAt = $state<Date | null>(null);
  let frameFailed = $state(false);
  let now = $state(new Date());

  async function refresh() {
    try {
      settings = await loadCameraSettings();
      if (settings.configured && !name) name = settings.name;
      error = '';
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load camera settings.';
    }
  }

  onMount(() => {
    void refresh();
    const timer = window.setInterval(() => {
      now = new Date();
      if (settings?.configured) tick += 1;
    }, 5000);
    return () => window.clearInterval(timer);
  });

  async function save() {
    if (!name.trim() || !sourceUrl.trim()) return;
    saving = true;
    error = '';
    try {
      settings = await saveCameraSettings({ name: name.trim(), sourceUrl: sourceUrl.trim() });
      sourceUrl = '';
      showForm = false;
      frameFailed = false;
      tick += 1;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not save the camera.';
    } finally {
      saving = false;
    }
  }

  async function clear() {
    try {
      settings = await clearCameraSettings();
      frameAt = null;
      showForm = false;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not remove the camera.';
    }
  }
</script>

<article class="wdg-card" aria-label="Camera">
  <h2><Camera size={17} /> Camera</h2>
  {#if settings?.configured}
    <p class="wdg-sub">
      {settings.name} · {settings.sourceSummary}
      {#if frameAt && !frameFailed} · <span class="wdg-live-dot on"></span> frame {timeAgo(frameAt.toISOString(), now)}{/if}
    </p>
    <div class="wdg-camera-frame">
      <img
        src={cameraFrameUrl(tick)}
        alt="Live frame from {settings.name}"
        onload={() => {
          frameAt = new Date();
          frameFailed = false;
        }}
        onerror={() => (frameFailed = true)}
      />
      {#if frameFailed}<p class="wdg-camera-down">Camera unreachable — check that it is on and the source URL is right.</p>{/if}
    </div>
    <div class="wdg-btn-row">
      <button class="wdg-btn small" onclick={() => (showForm = !showForm)}><Settings2 size={13} /> Reconfigure</button>
      <button class="wdg-btn small" onclick={() => void clear()}><Trash2 size={13} /> Remove</button>
    </div>
  {:else}
    <p class="wdg-sub">One IP camera, refreshed every few seconds</p>
    <p class="wdg-empty">
      No camera configured. Add an RTSP stream URL (rtsp://…) or a snapshot image URL
      (http://…/snapshot.jpg) from a camera on your network.
    </p>
    <div class="wdg-btn-row">
      <button class="wdg-btn small" onclick={() => (showForm = !showForm)}><Settings2 size={13} /> Configure camera</button>
    </div>
  {/if}

  {#if error}<p class="wdg-error">{error}</p>{/if}

  {#if showForm}
    <form
      class="wdg-form wdg-wol-form"
      onsubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label>
        Camera name
        <input class="wdg-input" bind:value={name} placeholder="Front door" maxlength="60" />
      </label>
      <label>
        Source URL (stored on the server, never shown again)
        <input class="wdg-input" bind:value={sourceUrl} placeholder="rtsp://user:pass@192.168.0.50:554/stream" maxlength="500" />
      </label>
      <button class="wdg-btn" type="submit" disabled={saving || !name.trim() || !sourceUrl.trim()}>
        {saving ? 'Saving…' : 'Save camera'}
      </button>
    </form>
  {/if}
</article>
