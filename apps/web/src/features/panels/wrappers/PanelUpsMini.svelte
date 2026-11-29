<script lang="ts">
  import UpsMiniWidget from '../../ups/UpsMiniWidget.svelte';
  import { panelNav } from '../nav';
</script>

<UpsMiniWidget onOpen={() => panelNav.go('ups')} />
