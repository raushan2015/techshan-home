<script lang="ts">
  import { Activity } from '@lucide/svelte';
  import type { SystemHistoryPoint } from '@techshan/contracts/dashboard';

  let { history }: { history: SystemHistoryPoint[] } = $props();

  const WIDTH = 640;
  const HEIGHT = 180;
  const PAD = 8;

  type SeriesKey = 'cpuPercent' | 'memoryPercent';

  function seriesPoints(points: SystemHistoryPoint[], key: SeriesKey): string {
    const present = points.filter((point) => point[key] !== null);
    if (present.length < 2) return '';
    const firstTime = new Date(present[0].time).getTime();
    const lastTime = new Date(present[present.length - 1].time).getTime();
    const span = Math.max(1, lastTime - firstTime);
    return present
      .map((point) => {
        const x = PAD + ((new Date(point.time).getTime() - firstTime) / span) * (WIDTH - 2 * PAD);
        const ratio = Math.min(1, Math.max(0, (point[key] as number) / 100));
        const y = HEIGHT - PAD - ratio * (HEIGHT - 2 * PAD);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  const cpuLine = $derived(seriesPoints(history, 'cpuPercent'));
  const memoryLine = $derived(seriesPoints(history, 'memoryPercent'));
</script>

<article class="sys-card" aria-label="History">
  <div class="sys-card-head">
    <div>
      <h2><Activity size={17} /> History</h2>
      <p class="sys-sub">CPU &amp; memory · last 30 minutes, sampled every 5 seconds</p>
    </div>
  </div>
  {#if cpuLine || memoryLine}
    <svg class="sys-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      {#if memoryLine}<polyline points={memoryLine} fill="none" stroke="#c084fc" stroke-width="2" />{/if}
      {#if cpuLine}<polyline points={cpuLine} fill="none" stroke="#4ade80" stroke-width="2" />{/if}
    </svg>
  {:else}
    <p class="sys-sub">Collecting history — samples are taken every 5 seconds, so the chart fills in as time passes.</p>
  {/if}
  <div class="sys-legend">
    <span><i style="background:#4ade80"></i>CPU %</span>
    <span><i style="background:#c084fc"></i>Memory %</span>
  </div>
</article>
