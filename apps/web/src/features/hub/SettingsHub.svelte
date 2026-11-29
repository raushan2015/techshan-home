<script lang="ts">
  import { ArrowLeft } from '@lucide/svelte';
  import type { DashboardStatus, WeatherSnapshot } from '../../services/dashboard';
  import { loadDashboardStatus } from '../../services/dashboard';
  import { HUB_SECTIONS, type HubSectionId } from './hub-nav';
  import WidgetsPage from '../widgets/WidgetsPage.svelte';
  import PanelsPage from '../panels/PanelsPage.svelte';
  import UpsConnectionCard from '../../components/UpsConnectionCard.svelte';
  import WebhooksCard from '../../components/WebhooksCard.svelte';
  import AutomationCard from '../../components/AutomationCard.svelte';
  import WolCard from '../wol/WolCard.svelte';
  import CameraCard from '../camera/CameraCard.svelte';
  import AiSessionsCard from '../aisessions/AiSessionsCard.svelte';
  import BrandingSection from './sections/BrandingSection.svelte';
  import WeatherSection from './sections/WeatherSection.svelte';
  import CalendarSection from './sections/CalendarSection.svelte';
  import ImmichSection from './sections/ImmichSection.svelte';
  import NotificationsSection from './sections/NotificationsSection.svelte';
  import './hub.css';

  let {
    section = $bindable<HubSectionId>('widgets'),
    onBack,
    status = $bindable<DashboardStatus>(),
    weather = $bindable<WeatherSnapshot>(),
  }: {
    section: HubSectionId;
    onBack: () => void;
    status: DashboardStatus;
    weather: WeatherSnapshot;
  } = $props();

  async function refreshStatus() {
    try { status = await loadDashboardStatus(); } catch { /* keep the current status */ }
  }
</script>

<section class="hub-panel" aria-label="Settings hub">
  <div class="hub-page-head">
    <button class="hub-back" onclick={onBack}><ArrowLeft size={15} /> Home</button>
    <h1>Settings Hub</h1>
    <span class="hub-pill">System</span>
  </div>

  <div class="hub-layout">
    <nav class="hub-nav" aria-label="Settings sections">
      {#each HUB_SECTIONS as item (item.id)}
        {@const Icon = item.icon}
        <button
          type="button"
          class="hub-nav-item"
          class:active={section === item.id}
          aria-current={section === item.id ? 'page' : undefined}
          onclick={() => (section = item.id)}
        >
          <Icon size={18} /><span>{item.label}</span>
        </button>
      {/each}
    </nav>

    <div class="hub-content">
      {#if section === 'widgets'}
        <WidgetsPage embedded />
      {:else if section === 'panels'}
        <PanelsPage embedded />
      {:else if section === 'ups-connection'}
        <UpsConnectionCard onsaved={refreshStatus} />
      {:else if section === 'webhooks'}
        <WebhooksCard />
      {:else if section === 'notifications'}
        <NotificationsSection />
      {:else if section === 'automation'}
        <AutomationCard />
      {:else if section === 'weather'}
        <WeatherSection bind:status bind:weather />
      {:else if section === 'wol'}
        <WolCard />
      {:else if section === 'camera'}
        <CameraCard />
      {:else if section === 'ai-sessions'}
        <AiSessionsCard />
      {:else if section === 'calendar'}
        <CalendarSection bind:status />
      {:else if section === 'photos'}
        <ImmichSection bind:status />
      {:else if section === 'branding'}
        <BrandingSection />
      {/if}
    </div>
  </div>
</section>
