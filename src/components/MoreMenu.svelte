<script lang="ts" module>
  import type { IconName } from '../util/icons';

  export interface MenuItem {
    label: string;
    icon: IconName;
    onselect: () => void;
    disabled?: boolean;
    /** Deleting: in the danger colour, last, after a rule. */
    danger?: boolean;
    /** A short value at the row's end ("Grid"). */
    value?: string;
  }
</script>

<script lang="ts">
  // "More" (style.md §8.24): the ≡ button, and a centred modal of the things
  // that don't earn a button of their own. Tiles for quick, parallel actions
  // (Stats, Queue); rows for what changes or opens something. Choosing one
  // closes the menu and does it; Escape, a tap outside or Back closes it
  // unchanged, and focus goes back to the button.
  import { tick } from 'svelte';
  import { pushBackHandler } from '../platform/native';
  import Icon from './Icon.svelte';

  interface Props {
    /** The button's name ("More library actions"). */
    label: string;
    /** The modal's title: the thing's name. */
    title: string;
    tiles?: MenuItem[];
    /** A section label over the tiles. */
    tilesLabel?: string;
    rows?: MenuItem[];
    /** A section label over the rows. */
    rowsLabel?: string;
  }

  let { label, title, tiles = [], tilesLabel, rows = [], rowsLabel }: Props = $props();
  let open = $state(false);
  let trigger: HTMLButtonElement;
  let dialog = $state<HTMLDialogElement>();
  const uid = $props.id();

  // Danger last, after a rule.
  const kept = $derived(rows.filter((r) => !r.danger));
  const danger = $derived(rows.filter((r) => r.danger));

  $effect(() => {
    if (!open || !dialog) return;
    const d = dialog;
    d.showModal();
    void tick().then(() => d.querySelector<HTMLElement>('.menu-tile, .menu-row')?.focus());
    const release = pushBackHandler(() => (open = false));
    return () => {
      release();
      if (d.open) d.close();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  });

  async function choose(item: MenuItem) {
    open = false;
    // The menu is gone before the action opens whatever comes next.
    await tick();
    item.onselect();
  }
</script>

{#snippet rowList(list: MenuItem[], name?: string)}
  <ul class="menu-list" aria-label={name}>
    {#each list as row (row.label)}
      <li>
        <button
          type="button"
          class="menu-row"
          class:is-danger={row.danger}
          disabled={row.disabled}
          onclick={() => void choose(row)}
        >
          <Icon name={row.icon} />
          <span class="menu-row-text">{row.label}</span>
          {#if row.value}<span class="menu-row-value">{row.value}</span>{/if}
          <Icon name="chevronRight" />
        </button>
      </li>
    {/each}
  </ul>
{/snippet}

<button
  bind:this={trigger}
  type="button"
  class="btn-icon more-trigger"
  aria-label={label}
  title={label}
  aria-haspopup="dialog"
  aria-expanded={open}
  onclick={() => (open = true)}
>
  <Icon name="menu" />
</button>

{#if open}
  <dialog
    bind:this={dialog}
    class="modal-dialog more-dialog"
    aria-labelledby="{uid}-title"
    onclick={(ev) => {
      if (ev.target === dialog) open = false;
    }}
    oncancel={(ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      open = false;
    }}
    onkeydown={(ev) => ev.key === 'Escape' && ev.stopPropagation()}
  >
    <div class="modal-card more-card">
      <div class="more-head">
        <h2 class="add-title" id="{uid}-title">{title}</h2>
        <button type="button" class="btn-icon" aria-label="Close" onclick={() => (open = false)}>
          <Icon name="x" />
        </button>
      </div>
      {#if tiles.length}
        {#if tilesLabel}<h3 class="t-section-label">{tilesLabel}</h3>{/if}
        <ul class="menu-tiles" aria-label={tilesLabel}>
          {#each tiles as tile (tile.label)}
            <li>
              <button
                type="button"
                class="menu-tile"
                disabled={tile.disabled}
                onclick={() => void choose(tile)}
              >
                <Icon name={tile.icon} />
                <span>{tile.label}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if rowsLabel && rows.length}<h3 class="t-section-label">{rowsLabel}</h3>{/if}
      {#if kept.length}{@render rowList(kept, rowsLabel)}{/if}
      {#if danger.length}{@render rowList(danger)}{/if}
    </div>
  </dialog>
{/if}

<style>
  .more-card {
    max-width: 420px;
    padding: 1.5rem 1.5rem 0.5rem;
  }
  .more-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
  }
  .more-head .add-title {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .more-card :global(.t-section-label) {
    margin: 0 0 var(--space-2);
  }
  .menu-row:disabled {
    color: var(--text-faint);
    cursor: default;
  }
</style>
