<script lang="ts" generics="V extends string">
  import { fitSegments } from 'dusk-dawn';

  // style.md §8.4: two to four short, mutually exclusive options. A full one
  // shares the row evenly and, once a word no longer fits, folds into two
  // columns (fitSegments) rather than clipping or scrolling.
  interface Props {
    options: { value: V; label: string }[];
    value: V;
    label: string;
    /** The new value, and the option chosen (a theme change spreads from it). */
    onchange?: (value: V, from: HTMLElement) => void;
    /** Stretch across the row, the options sharing it evenly. */
    full?: boolean;
  }

  let { options, value = $bindable(), label, onchange, full = false }: Props = $props();
</script>

{#snippet choices()}
  {#each options as opt (opt.value)}
    <button
      type="button"
      role="radio"
      aria-checked={opt.value === value}
      onclick={(ev) => {
        if (opt.value === value) return;
        value = opt.value;
        onchange?.(opt.value, ev.currentTarget);
      }}>{opt.label}</button
    >
  {/each}
{/snippet}

{#if full}
  <div class="segmented full" role="radiogroup" aria-label={label} use:fitSegments>
    {@render choices()}
  </div>
{:else}
  <div class="segmented" role="radiogroup" aria-label={label}>
    {@render choices()}
  </div>
{/if}
