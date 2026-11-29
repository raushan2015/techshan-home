<script lang="ts">
  import ServerMiniWidget from '../../system/ServerMiniWidget.svelte';
  import { panelNav } from '../nav';
</script>

<ServerMiniWidget onOpen={() => panelNav.go('server')} />
