<script lang="ts">
  import { fmtPercent, gaugeColor } from './format';

  let {
    percent,
    label,
    sub,
  }: {
    percent: number | null;
    label: string;
    sub: string;
  } = $props();

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const clamped = $derived(Math.min(100, Math.max(0, percent ?? 0)));
  const offset = $derived(circumference * (1 - clamped / 100));
  const color = $derived(gaugeColor(percent));
</script>

<div class="sys-gauge-wrap">
  <div class="sys-gauge" role="img" aria-label={`${label} ${fmtPercent(percent)}`}>
    <svg width="132" height="132" viewBox="0 0 132 132">
      <circle cx="66" cy="66" r={radius} fill="none" stroke="rgba(255,255,255,.12)" stroke-width="9" />
      <circle
        cx="66" cy="66" r={radius} fill="none" stroke={color} stroke-width="9" stroke-linecap="round"
        stroke-dasharray={circumference} stroke-dashoffset={offset}
      />
    </svg>
    <div class="sys-gauge-center">
      <strong>{fmtPercent(percent)}</strong>
      <span>{label}</span>
    </div>
  </div>
  <p class="sys-gauge-sub">{sub}</p>
</div>
