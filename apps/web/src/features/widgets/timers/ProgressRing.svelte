<script lang="ts">
  let { fraction, size = 132, children }: { fraction: number; size?: number; children?: import('svelte').Snippet } = $props();

  const stroke = 9;
  const radius = $derived((size - stroke) / 2);
  const circumference = $derived(2 * Math.PI * radius);
  const clamped = $derived(Math.min(1, Math.max(0, fraction)));
</script>

<div class="wdg-ring" style="width:{size}px;height:{size}px">
  <svg width={size} height={size}>
    <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,.12)" stroke-width={stroke} />
    <circle
      cx={size / 2}
      cy={size / 2}
      r={radius}
      fill="none"
      stroke="#fbbf24"
      stroke-width={stroke}
      stroke-linecap="round"
      stroke-dasharray={circumference}
      stroke-dashoffset={circumference * (1 - clamped)}
      transform={`rotate(-90 ${size / 2} ${size / 2})`}
    />
  </svg>
  <div class="wdg-ring-center">{@render children?.()}</div>
</div>
