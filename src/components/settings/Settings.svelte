<script lang="ts">
  import { Switch, reveal } from 'dusk-dawn';
  import { EGGS, eggsFound } from '../../util/delight';
  import { haptics, setHaptics } from '../../state/haptics.svelte';
  import { getSetting } from '../../util/settings';
  import { pushBackHandler } from '../../platform/native';
  import Icon from '../Icon.svelte';
  import Segmented from '../Segmented.svelte';
  import DataSection from './DataSection.svelte';
  import SearchSection from './SearchSection.svelte';
  import BackupSection from './BackupSection.svelte';
  import { GOOGLE, TMDB } from './search-keys';
  import { setTheme, theme, type ThemeChoice } from '../../platform/theme.svelte';
  import { chooseRatingScale, ratingView } from '../../state/rating-scale.svelte';
  import type { RatingScale } from '../../util/stars';

  // Settings, a screen of its own over the library (style.md §8.17): the
  // compact header with Back, then Appearance, Backup, Your data, Search and
  // About, each a section label over a panel of rows. Back, Escape or the
  // system Back returns to the library. The saved keys load first (from the
  // Keystore, read once at start-up, so at once).
  let { onclose }: { onclose: () => void } = $props();
  let values = $state<Record<string, string> | null>(null);
  let title = $state<HTMLElement>();

  $effect(() => {
    void (async () => {
      const keys = [TMDB.key, GOOGLE.key];
      const loaded = await Promise.all(keys.map((k) => getSetting(k, '')));
      values = Object.fromEntries(keys.map((k, i) => [k, loaded[i] ?? '']));
    })();
  });

  // The screen starts at its top, with focus on its title for screen readers.
  $effect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    title?.focus({ preventScroll: true });
    return pushBackHandler(() => onclose());
  });

  const SCALES: { value: '5' | '10'; label: string }[] = [
    { value: '5', label: 'Stars' },
    { value: '10', label: 'Out of 10' }
  ];

  const THEMES: { value: ThemeChoice; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'dark', label: 'Dusk' },
    { value: 'light', label: 'Dawn' }
  ];
</script>

<svelte:window
  onkeydown={(ev) => {
    // Escape goes back, unless a dialog or a field took it first.
    if (ev.key !== 'Escape' || ev.defaultPrevented || document.querySelector('dialog[open]')) return;
    onclose();
  }}
/>

<section class="settings-screen dd-screen" id="settingsScreen" aria-labelledby="settings-title">
  <header class="screen-header">
    <button
      type="button"
      class="btn-icon screen-header-back"
      aria-label="Back"
      title="Back"
      onclick={onclose}
    >
      <Icon name="chevronLeft" />
    </button>
    <h1 class="screen-header-title" id="settings-title" tabindex="-1" bind:this={title}>Settings</h1>
  </header>

  <h2 class="t-section-label" id="set-appearance">Appearance</h2>
  <div class="panel settings-group" role="group" aria-labelledby="set-appearance">
    <div class="settings-row">
      <div class="settings-row-text">
        <span class="settings-row-title">Theme</span>
        <span class="settings-row-hint">System follows your device.</span>
      </div>
      <Segmented
        options={THEMES}
        value={theme.choice}
        label="Theme"
        onchange={(choice, from) => void reveal(from, () => setTheme(choice))}
      />
    </div>
    <div class="settings-row">
      <div class="settings-row-text">
        <span class="settings-row-title">Ratings</span>
        <span class="settings-row-hint">Out of 10 takes half points, like 7.5.</span>
      </div>
      <Segmented
        options={SCALES}
        value={String(ratingView.scale) as '5' | '10'}
        label="Rating scale"
        onchange={(scale) => chooseRatingScale(Number(scale) as RatingScale)}
      />
    </div>
    <Switch
      id="switchHaptics"
      checked={haptics.on}
      label="Haptics"
      hint="A light tick as you choose, and a buzz when you finish something."
      onchange={setHaptics}
    />
  </div>

  {#if values}
    <BackupSection />
    <DataSection />
    <SearchSection {values} />

    <h2 class="t-section-label" id="set-about">About</h2>
    <div class="panel settings-group" role="group" aria-labelledby="set-about">
      <div class="settings-row">
        <div class="settings-row-text">
          <span class="settings-row-title">BookShelf</span>
          <span class="settings-row-hint">
            Film and TV data and posters come from <a
              href="https://www.themoviedb.org"
              target="_blank"
              rel="noopener">TMDB</a
            >. This product uses the TMDB API but is not endorsed or certified by TMDB.
          </span>
        </div>
        <span class="settings-row-value">{__APP_VERSION__}</span>
      </div>
      <div class="settings-row">
        <div class="settings-row-text"><span class="settings-row-title">Easter eggs</span></div>
        <span class="settings-row-value" id="eggCount">{eggsFound()} of {EGGS.length} found</span>
      </div>
    </div>
    <p class="field-hint settings-footnote">
      <em>Private.</em> Your shelf lives on this device. Searches go to the services above, and nothing else leaves
      it.
    </p>
  {/if}
</section>

<style>
  /* Each group: its label, then its panel, a section apart (style.md §8.17). */
  .settings-screen :global(.t-section-label) {
    margin: var(--space-6) 0 0;
  }
  .settings-screen :global(.screen-header + .t-section-label) {
    margin-top: 0;
  }
  /* Anything longer than a row's hint goes under its group. */
  .settings-screen :global(.settings-group ~ :is(.field-hint, .settings-notice, .settings-actions)) {
    margin: var(--space-3) 0 0;
  }
  /* At large text a row's choices drop under its title, and fit the row there. */
  .settings-screen :global(.settings-row > .segmented) {
    max-width: 100%;
  }
  /* The title takes focus for screen readers; it isn't a control, so no ring. */
  .screen-header-title:focus {
    outline: none;
  }
  .settings-footnote em {
    color: var(--accent-amber);
  }
</style>
