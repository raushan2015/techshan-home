<script lang="ts">
  import { ArrowDown, ArrowUp, Network } from '@lucide/svelte';
  import type { SystemStats } from '@techshan/contracts/dashboard';
  import { fmtRate } from './format';

  let { stats }: { stats: SystemStats } = $props();
</script>

<article class="sys-card" aria-label="Network">
  <h2><Network size={17} /> Network</h2>
  <p class="sys-sub">App container traffic on {stats.network.interface} — the host's other traffic is not visible from inside the container</p>
  <div class="sys-net-rates">
    <div class="sys-net-rate">
      <span><ArrowDown size={15} /> Download</span>
      <strong>{fmtRate(stats.network.rxBytesPerSec)}</strong>
    </div>
    <div class="sys-net-rate">
      <span><ArrowUp size={15} /> Upload</span>
      <strong>{fmtRate(stats.network.txBytesPerSec)}</strong>
    </div>
  </div>
</article>
