<script lang="ts">
  import { onMount } from 'svelte';
  import { Webhook, Copy, Check } from '@lucide/svelte';
  import { loadWebhookSettings, saveWebhookToken } from '../services/notifications-api';

  let tokenSet = $state(false);
  let loading = $state(true);
  let saving = $state(false);
  let errorMessage = $state('');
  let successMessage = $state('');
  /** The freshly generated token, shown exactly once so it can be copied. */
  let freshToken = $state('');
  let copied = $state('');
  let origin = $state('');

  const notifyUrl = $derived(`${origin}/api/v1/hooks/notify`);
  const valueUrl = $derived(`${origin}/api/v1/hooks/value`);
  const tokenHeader = $derived(freshToken ? ` \\\n  -H 'x-webhook-token: ${freshToken}'` : '');
  const notifyCurl = $derived(
    `curl -X POST ${notifyUrl} \\\n  -H 'content-type: application/json'${tokenHeader} \\\n  -d '{"title":"Backup finished","level":"info"}'`,
  );
  const valueCurl = $derived(
    `curl -X POST ${valueUrl} \\\n  -H 'content-type: application/json'${tokenHeader} \\\n  -d '{"key":"pool.temp","value":21.5,"unit":"°C","label":"Pool"}'`,
  );

  onMount(async () => {
    origin = window.location.origin;
    try {
      tokenSet = (await loadWebhookSettings()).tokenSet;
    } catch {
      errorMessage = 'Could not load webhook settings.';
    } finally {
      loading = false;
    }
  });

  function generateToken(): string {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  async function onGenerate() {
    saving = true; errorMessage = ''; successMessage = '';
    const token = generateToken();
    try {
      tokenSet = (await saveWebhookToken(token)).tokenSet;
      freshToken = token;
      successMessage = 'Token saved. Copy it now — for security it is not shown again.';
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Could not save the webhook token.';
    } finally {
      saving = false;
    }
  }

  async function onRemove() {
    saving = true; errorMessage = ''; successMessage = '';
    try {
      tokenSet = (await saveWebhookToken(null)).tokenSet;
      freshToken = '';
      successMessage = 'Token removed. The webhook endpoints are open again.';
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Could not remove the webhook token.';
    } finally {
      saving = false;
    }
  }

  async function copy(text: string, which: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied = which;
      setTimeout(() => { if (copied === which) copied = ''; }, 2000);
    } catch { /* clipboard unavailable — the text stays selectable */ }
  }
</script>

<section class="webhooks-section" aria-labelledby="webhooks-settings-title">
  <div class="panel-section-label" id="webhooks-settings-title"><Webhook size={15} /> WEBHOOKS</div>
  <p class="weather-setting-description">Let scripts and other machines talk to this dashboard: push a notification into the bell inbox, or publish a live value that appears as a tile on the Server page.</p>

  <label class="field-label" for="webhook-notify-url">Notification endpoint</label>
  <div class="webhooks-url-row">
    <input class="oauth-field" id="webhook-notify-url" readonly value={notifyUrl} spellcheck="false" />
    <button class="calendar-action-button" type="button" onclick={() => void copy(notifyCurl, 'notify')}>
      {#if copied === 'notify'}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy curl{/if}
    </button>
  </div>
  <code class="webhooks-code">{notifyCurl}</code>

  <label class="field-label" for="webhook-value-url">Live value endpoint</label>
  <div class="webhooks-url-row">
    <input class="oauth-field" id="webhook-value-url" readonly value={valueUrl} spellcheck="false" />
    <button class="calendar-action-button" type="button" onclick={() => void copy(valueCurl, 'value')}>
      {#if copied === 'value'}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy curl{/if}
    </button>
  </div>
  <code class="webhooks-code">{valueCurl}</code>

  <div class="webhooks-token-head">
    <span class="field-label">Webhook token</span>
    <span class="ups-status-pill {tokenSet ? 'connected' : 'disconnected'}"><span class="dot"></span>{loading ? 'Loading…' : tokenSet ? 'Token set' : 'No token — endpoints open'}</span>
  </div>
  {#if tokenSet}
    <p class="calendar-setup-hint">Requests to the endpoints above must send this token in the <code>x-webhook-token</code> header (or as <code>?token=</code>). Only its hash is stored on this server; the token itself is never shown again.</p>
  {:else}
    <p class="calendar-setup-hint">Without a token, anyone who can reach this dashboard on your network can post notifications and values. Set one if the dashboard is reachable beyond your household.</p>
  {/if}
  {#if freshToken}
    <label class="field-label" for="webhook-fresh-token">Your new token (shown once)</label>
    <div class="webhooks-url-row">
      <input class="oauth-field" id="webhook-fresh-token" readonly value={freshToken} spellcheck="false" />
      <button class="calendar-action-button" type="button" onclick={() => void copy(freshToken, 'token')}>
        {#if copied === 'token'}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy{/if}
      </button>
    </div>
  {/if}
  <div class="calendar-actions">
    <button class="calendar-action-button" type="button" onclick={() => void onGenerate()} disabled={saving || loading}>{saving ? 'Saving…' : tokenSet ? 'Regenerate token' : 'Generate token'}</button>
    {#if tokenSet}<button class="calendar-disconnect-button" type="button" onclick={() => void onRemove()} disabled={saving}>Remove token</button>{/if}
  </div>
  {#if errorMessage}<p class="settings-message error-message" role="alert">{errorMessage}</p>{/if}
  {#if successMessage}<p class="settings-message success-message" role="status">{successMessage}</p>{/if}
</section>
