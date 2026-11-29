<script lang="ts">
  import { onMount } from 'svelte';
  import type { BrandingConfig } from '../../../services/dashboard';
  import { loadBranding, removeBrandingLogo, saveBrandingName, uploadBrandingLogo } from '../../../services/dashboard';

  let branding = $state<BrandingConfig>({ name: null, customLogo: false, logoUpdatedAt: null });
  let brandNameInput = $state('');
  let brandSaving = $state(false);
  let brandError = $state('');
  let brandMessage = $state('');

  const brandLogoSrc = $derived(branding.customLogo && branding.logoUpdatedAt ? `/api/v1/settings/branding/logo?v=${encodeURIComponent(branding.logoUpdatedAt)}` : '/logo-mark.png');

  onMount(async () => {
    try {
      branding = await loadBranding();
      brandNameInput = branding.name ?? '';
    } catch { /* keep the defaults; saving still works */ }
  });

  async function saveBrandName() {
    brandSaving = true; brandError = ''; brandMessage = '';
    const name = brandNameInput.trim();
    try {
      branding = await saveBrandingName(name === '' ? null : name);
      brandNameInput = branding.name ?? '';
      brandMessage = branding.name ? 'Brand name saved.' : 'Default brand name restored.';
      window.dispatchEvent(new Event('branding-updated'));
    } catch (error) { brandError = error instanceof Error ? error.message : 'Could not save the brand name.'; }
    finally { brandSaving = false; }
  }

  async function onLogoChosen(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      brandError = 'Choose a PNG, JPEG, or WebP image.';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      brandError = 'The logo must be 2 MB or smaller.';
      return;
    }
    brandSaving = true; brandError = ''; brandMessage = '';
    try {
      branding = await uploadBrandingLogo(file);
      brandMessage = 'Custom logo saved.';
      window.dispatchEvent(new Event('branding-updated'));
    } catch (error) { brandError = error instanceof Error ? error.message : 'Could not use this image as the logo.'; }
    finally { brandSaving = false; }
  }

  async function resetLogo() {
    brandSaving = true; brandError = ''; brandMessage = '';
    try {
      branding = await removeBrandingLogo();
      brandMessage = 'Default logo restored.';
      window.dispatchEvent(new Event('branding-updated'));
    } catch (error) { brandError = error instanceof Error ? error.message : 'Could not remove the custom logo.'; }
    finally { brandSaving = false; }
  }
</script>

<section class="branding-settings-section" aria-labelledby="branding-settings-title">
  <div class="panel-section-label" id="branding-settings-title">BRAND NAME & LOGO</div>
  <p class="weather-setting-description">Choose how this dashboard is named and marked on every screen. Leave the name empty to show the default TECHSHAN-HOME.</p>
  <label class="field-label" for="brand-name">Brand name</label>
  <div class="location-search-row">
    <input id="brand-name" bind:value={brandNameInput} placeholder="TECHSHAN-HOME" maxlength="40" autocomplete="off" />
    <button class="search-location-button" type="button" onclick={saveBrandName} disabled={brandSaving}>{brandSaving ? 'Saving' : 'Save name'}</button>
  </div>
  <div class="branding-logo-row">
    <span class="brand-logo-preview"><img src={brandLogoSrc} alt="Current brand logo" /></span>
    <div class="branding-logo-actions">
      <input id="brand-logo-input" type="file" accept="image/png,image/jpeg,image/webp" hidden onchange={onLogoChosen} />
      <button class="calendar-action-button" type="button" onclick={() => document.getElementById('brand-logo-input')?.click()} disabled={brandSaving}>{brandSaving ? 'Working...' : 'Upload logo'}</button>
      {#if branding.customLogo}<button class="calendar-disconnect-button" type="button" onclick={resetLogo} disabled={brandSaving}>Reset logo</button>{/if}
    </div>
  </div>
  <p class="calendar-setup-hint">PNG, JPEG, or WebP up to 2 MB. It fills the top-bar mark on every dashboard screen.</p>
  {#if brandError}<p class="settings-message error-message" role="alert">{brandError}</p>{/if}
  {#if brandMessage}<p class="settings-message success-message" role="status">{brandMessage}</p>{/if}
</section>
