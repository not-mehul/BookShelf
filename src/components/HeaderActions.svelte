<script lang="ts">
  import { ui } from '../state/ui.svelte';
  import Icon from './Icon.svelte';

  // The header's one action, Settings (style.md §8.8): the same in the page
  // header and in the bar that floats in on the way back up. Stats and the
  // queue are in the library's More menu.
</script>

<div class="header-controls">
  <button
    type="button"
    class="btn-icon"
    aria-label="Settings"
    title="Settings"
    onclick={() => ui.openSettings()}
  >
    <Icon name="settings" />
  </button>
</div>
