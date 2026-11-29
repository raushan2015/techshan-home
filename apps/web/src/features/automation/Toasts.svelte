<script lang="ts">
  import { TriangleAlert, Info, X } from '@lucide/svelte';
  import { toasts } from './toasts.svelte';
  import './automation.css';
</script>

<div class="toast-stack" aria-live="polite">
  {#each toasts.toasts as toast (toast.id)}
    <div class="toast" class:alert={toast.level === 'alert'} role="status">
      <button type="button" class="toast-main" onclick={() => toasts.activate(toast)}>
        {#if toast.level === 'alert'}<TriangleAlert size={17} />{:else}<Info size={17} />{/if}
        <span class="toast-text">
          <strong>{toast.title}</strong>
          {#if toast.body}<small>{toast.body}</small>{/if}
        </span>
      </button>
      <button type="button" class="toast-close" aria-label="Dismiss" onclick={() => toasts.dismiss(toast.id)}><X size={14} /></button>
    </div>
  {/each}
</div>
