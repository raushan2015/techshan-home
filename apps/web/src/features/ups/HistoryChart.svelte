<script lang="ts">
  import { Activity } from '@lucide/svelte';
  import type { UpsHistory, UpsHistoryPoint, UpsHistoryRange } from '@techshan/contracts/dashboard';

  let {
    history,
    range,
    onRangeChange,
  }: {
    history: UpsHistory | null;
    range: UpsHistoryRange;
    onRangeChange: (range: UpsHistoryRange) => void;
  } = $props();

  const WIDTH = 640;
  const HEIGHT = 180;
  const PAD = 8;

  type Series = { points: string; color: string };
  type SeriesKey = 'outputVoltage' | 'inputVoltage' | 'loadPercent';

  function seriesPoints(points: UpsHistoryPoint[], key: SeriesKey, min: number, max: number): string {
    const present = points.filter((point) => point[key] !== null);
    if (present.length < 2) return '';
    const firstTime = new Date(present[0].time).getTime();
    const lastTime = new Date(present[present.length - 1].time).getTime();
    const span = Math.max(1, lastTime - firstTime);
    return present
      .map((point) => {
        const x = PAD + ((new Date(point.time).getTime() - firstTime) / span) * (WIDTH - 2 * PAD);
        const ratio = Math.min(1, Math.max(0, ((point[key] as number) - min) / (max - min)));
        const y = HEIGHT - PAD - ratio * (HEIGHT - 2 * PAD);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  const series = $derived.by<Record<SeriesKey, Series>>(() => {
    const points = history?.points ?? [];
    return {
      // Voltages share a fixed 180–260 V window so wiggles stay honest.
      outputVoltage: { points: seriesPoints(points, 'outputVoltage', 180, 260), color: '#4ade80' },
      inputVoltage: { points: seriesPoints(points, 'inputVoltage', 180, 260), color: '#fbbf24' },
      loadPercent: { points: seriesPoints(points, 'loadPercent', 0, 100), color: '#c084fc' },
    };
  });

  const ranges: Array<{ id: UpsHistoryRange; label: string }> = [
    { id: '24h', label: '24H' },
    { id: '7d', label: '7D' },
    { id: '30d', label: '30D' },
  ];
</script>

<article class="ups-card" aria-label="History">
  <div class="ups-card-head">
    <div>
      <h2><Activity size={17} /> History</h2>
      <p class="ups-sub">Input/output voltage &amp; load · stored history (30 days)</p>
    </div>
    <div class="ups-tabs" role="tablist" aria-label="History range">
      {#each ranges as item}
        <button class:active={range === item.id} onclick={() => onRangeChange(item.id)}>{item.label}</button>
      {/each}
    </div>
  </div>
  {#if series.outputVoltage.points || series.inputVoltage.points}
    <svg class="ups-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      {#each Object.values(series) as line}
        {#if line.points}<polyline points={line.points} fill="none" stroke={line.color} stroke-width="2" />{/if}
      {/each}
    </svg>
  {:else}
    <p class="ups-sub">Collecting history — samples are recorded every minute, so the chart fills in as time passes.</p>
  {/if}
  <div class="ups-legend">
    <span><i style="background:#4ade80"></i>Output Voltage</span>
    <span><i style="background:#fbbf24"></i>Input Voltage</span>
    <span><i style="background:#c084fc"></i>Load %</span>
  </div>
</article>
