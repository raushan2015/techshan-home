<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowLeft } from '@lucide/svelte';
  import { loadWeatherSnapshot, type WeatherSnapshot } from '../../services/dashboard';
  import { planner } from './planner.svelte';
  import PomodoroCard from './timers/PomodoroCard.svelte';
  import QuickTimerCard from './timers/QuickTimerCard.svelte';
  import StopwatchCard from './timers/StopwatchCard.svelte';
  import CountdownCard from './timers/CountdownCard.svelte';
  import ChecklistCard from './checklist/ChecklistCard.svelte';
  import NoteCard from './note/NoteCard.svelte';
  import ClocksCard from './clocks/ClocksCard.svelte';
  import WordClockCard from './wordclock/WordClockCard.svelte';
  import TimeProgressCard from './timeprogress/TimeProgressCard.svelte';
  import SunMoonCard from './sunmoon/SunMoonCard.svelte';
  import AirQualityCard from './airquality/AirQualityCard.svelte';
  import RatesCard from './rates/RatesCard.svelte';
  import NewsCard from './news/NewsCard.svelte';
  import WolCard from '../wol/WolCard.svelte';
  import AiSessionsCard from '../aisessions/AiSessionsCard.svelte';
  import CameraCard from '../camera/CameraCard.svelte';
  import './widgets.css';

  // `embedded` renders the page inside the Settings Hub: the hub
  // supplies the page chrome, so the standalone head (back button and
  // title) is hidden.
  let { onBack, embedded = false }: { onBack?: () => void; embedded?: boolean } = $props();

  let weather = $state<WeatherSnapshot | null>(null);

  onMount(() => {
    void planner.load();
    void loadWeatherSnapshot()
      .then((snapshot) => (weather = snapshot))
      .catch(() => undefined);
  });

  const location = $derived(weather?.location ?? null);
</script>

<section class="wdg-panel" aria-label="Widgets">
  {#if !embedded}
    <div class="wdg-page-head">
      <button class="wdg-back" onclick={onBack}><ArrowLeft size={15} /> Home</button>
      <h1>Widgets</h1>
      <span class="wdg-pill">Widget pack</span>
    </div>
  {/if}

  {#if planner.error}<p class="wdg-error">{planner.error}</p>{/if}

  <div class="wdg-grid">
    <PomodoroCard />
    <QuickTimerCard />
    <StopwatchCard />
    <CountdownCard />
    <ChecklistCard />
    <NoteCard />
    <ClocksCard />
    <WordClockCard />
    <TimeProgressCard />
    <SunMoonCard {location} />
    <AirQualityCard />
    <RatesCard />
    <NewsCard />
    <WolCard />
    <AiSessionsCard />
    <CameraCard />
  </div>
</section>
