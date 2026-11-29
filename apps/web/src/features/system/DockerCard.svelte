<script lang="ts">
  import { Container, Play, RotateCcw, Square } from '@lucide/svelte';
  import type { SystemDockerContainer, SystemDockerResponse } from '@techshan/contracts/dashboard';
  import type { SystemDockerAction } from '../../services/system-api';
  import { systemStore } from './system-store.svelte';

  let { docker }: { docker: SystemDockerResponse | null } = $props();

  type Action = SystemDockerAction['action'];

  let busyId = $state<string | null>(null);
  let pending = $state<{ id: string; action: Action; name: string } | null>(null);
  let feedback = $state<{ kind: 'confirming' | 'ok' | 'error'; text: string } | null>(null);

  const guardedActions: Action[] = ['stop', 'restart'];
  const actionVerbs: Record<Action, string> = { start: 'Start', stop: 'Stop', restart: 'Restart' };
  const actionGerunds: Record<Action, string> = { start: 'Starting', stop: 'Stopping', restart: 'Restarting' };

  async function run(container: SystemDockerContainer, action: Action) {
    // Guarded actions arm on the first click and only run from the
    // inline confirm box — the same pattern as the UPS shutdown controls.
    if (guardedActions.includes(action) && !(pending?.id === container.id && pending?.action === action)) {
      pending = { id: container.id, action, name: container.name };
      feedback = null;
      return;
    }
    pending = null;
    busyId = container.id;
    feedback = { kind: 'confirming', text: `${actionGerunds[action]} ${container.name} — confirming…` };
    try {
      const result = await systemStore.dockerAction(container.id, action);
      const after = result.containers.find((entry) => entry.id === container.id);
      const reached = action === 'stop' ? after !== undefined && after.state !== 'running' : after?.state === 'running';
      feedback = reached
        ? { kind: 'ok', text: `${container.name} is now ${after?.state}.` }
        : {
            kind: 'error',
            text: `${container.name} has not reached the expected state yet (currently ${after?.state ?? 'not listed'}) — the list refreshes every few seconds.`,
          };
    } catch (error) {
      feedback = { kind: 'error', text: error instanceof Error ? error.message : 'Docker action failed.' };
    } finally {
      busyId = null;
    }
  }
</script>

<article class="sys-card" aria-label="Docker containers">
  <h2><Container size={17} /> Docker</h2>
  <p class="sys-sub">Containers on the host, via the Docker socket</p>

  {#if docker === null}
    <p class="sys-sub">Loading containers…</p>
  {:else if !docker.available}
    <p class="sys-error">{docker.error ?? 'Docker is unavailable.'}</p>
  {:else if !docker.containers.length}
    <p class="sys-sub">No containers found.</p>
  {:else}
    <div class="sys-docker-list">
      {#each docker.containers as container}
        <div class="sys-docker-row">
          <div class="sys-docker-main">
            <span class="sys-state-pill {container.state === 'running' ? 'running' : ''}">
              <span class="dot"></span>{container.state}
            </span>
            <div class="sys-docker-names">
              <strong>{container.name}{#if container.isSelf}<span class="sys-self-chip">this app</span>{/if}</strong>
              <span>{container.image} · {container.status}</span>
            </div>
          </div>
          <div class="sys-docker-actions">
            {#if container.state !== 'running'}
              <button class="sys-btn small" disabled={busyId !== null} onclick={() => void run(container, 'start')}>
                <Play size={13} /> Start
              </button>
            {/if}
            {#if !container.isSelf}
              {#if container.state === 'running'}
                <button class="sys-btn small" disabled={busyId !== null} onclick={() => void run(container, 'restart')}>
                  <RotateCcw size={13} /> Restart
                </button>
                <button class="sys-btn small danger" disabled={busyId !== null} onclick={() => void run(container, 'stop')}>
                  <Square size={13} /> Stop
                </button>
              {/if}
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}

  {#if pending}
    <div class="sys-confirm" role="alertdialog" aria-label="Confirm container action">
      <p style="margin:0 0 10px">
        {pending.action === 'stop'
          ? `Stop ${pending.name}? Anything using it loses it until it is started again.`
          : `Restart ${pending.name}? It will be unavailable for a few seconds.`}
      </p>
      <div class="sys-btn-row" style="margin-top:0">
        <button
          class="sys-btn danger"
          disabled={busyId !== null}
          onclick={() => {
            const target = docker?.containers.find((entry) => entry.id === pending?.id);
            if (target && pending) void run(target, pending.action);
          }}
        >Yes, {actionVerbs[pending.action].toLowerCase()} it</button>
        <button class="sys-btn" onclick={() => (pending = null)}>Cancel</button>
      </div>
    </div>
  {/if}

  {#if feedback}
    {#if feedback.kind === 'confirming'}
      <p class="sys-verify">⏳ {feedback.text}</p>
    {:else if feedback.kind === 'ok'}
      <p class="sys-ok">✓ {feedback.text}</p>
    {:else}
      <p class="sys-error">⚠ {feedback.text}</p>
    {/if}
  {/if}
</article>
