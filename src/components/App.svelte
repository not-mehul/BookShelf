<script lang="ts">
  import { ui } from '../state/ui.svelte';
  import HeaderActions from './HeaderActions.svelte';
  import Icon from './Icon.svelte';
  import IdleCat from './IdleCat.svelte';
  import IdleDock from './IdleDock.svelte';
  import Library from './Library.svelte';
  import Modal from './Modal.svelte';
  import ModalContent from './ModalContent.svelte';
  import Settings from './settings/Settings.svelte';
  import { Toast, eyebrowDate, konami, play, secretTaps } from 'dusk-dawn';
  import { cheer, hatch } from '../util/delight';

  // Easter eggs (style.md §11.3). The Konami code turns every cover face out;
  // seven taps on the title get you shushed.
  let titleWord = $state<HTMLElement>();
  $effect(() =>
    konami(() => {
      for (const [i, card] of [...document.querySelectorAll('.entry-card')].slice(0, 30).entries()) {
        setTimeout(() => play(card, 'flip'), 45 * i);
      }
      cheer(null, { count: 70 });
      hatch('konami', 'Every cover, turned face out.');
    })
  );
  // Whole-height sheets: these load or change as they're used, and a sheet that
  // grew under the finger would jump. Short dialogs fit their content.
  const FULL_HEIGHT = new Set(['entry', 'add', 'refresh', 'queue', 'stats']);
  // On a phone, forms and long lists rise as sheets; a preview to share is a
  // centred modal, as pickers and menus are (style.md §8.10).
  const CENTRED = new Set(['share']);

  // Settings is a screen over the library (style.md §8.17). The library stays
  // underneath, hidden, so Back finds it as it was: its filter and its place.
  let libraryY = 0;
  $effect.pre(() => {
    if (ui.settingsOpen) {
      libraryY = window.scrollY;
      return () => {
        const y = libraryY;
        requestAnimationFrame(() => {
          window.scrollTo({ top: y, behavior: 'instant' });
          // Focus goes back to the gear that opened it.
          document
            .querySelector<HTMLElement>('.site-header [aria-label="Settings"]')
            ?.focus({ preventScroll: true });
        });
      };
    }
  });

  function hush() {
    play(titleWord, 'wiggle');
    hatch('title', 'Shh. This is a library.');
  }
</script>

{#if ui.settingsOpen}
  <Settings onclose={() => ui.closeSettings()} />
{/if}

<!-- The day, the name, then Settings (style.md §8.8). The library's tabs stay
     pinned under the status bar as the shelf scrolls. -->
<!-- .dd-screen: what slides going to Settings and back (style.md §11.2). -->
<div class="home dd-screen" hidden={ui.settingsOpen}>
  <header class="site-header">
    <div class="title-block">
      <p class="eyebrow">{eyebrowDate(new Date())}</p>
      <h1 class="t-page-title" use:secretTaps={{ count: 7, onunlock: hush }}>
        <em class="title-word" bind:this={titleWord}>BookShelf</em>
      </h1>
      <p class="t-tagline">Books, films, shows and the lines worth keeping</p>
    </div>
    <HeaderActions />
  </header>

  <div id="screen">
    <Library />
  </div>

  <button
    type="button"
    class="fab"
    aria-label="Add to catalog"
    title="Add to catalog"
    onclick={() => ui.openAdd()}
  >
    <Icon name="plus" />
  </button>
</div>

<IdleDock label="The library cat" disabled={!!ui.modal || ui.settingsOpen}><IdleCat /></IdleDock>

<Toast
  toast={ui.toast}
  onpause={() => ui.pauseToast()}
  onresume={() => ui.resumeToast()}
  onaction={() => ui.actOnToast()}
/>

{#if ui.modal}
  <Modal
    contentKey={ui.modalKey}
    size={FULL_HEIGHT.has(ui.modal.kind) ? 'full' : 'auto'}
    sheet={!CENTRED.has(ui.modal.kind)}
    onclose={() => ui.close()}
  >
    {#key ui.modalKey}
      <ModalContent modal={ui.modal} />
    {/key}
  </Modal>
{/if}
