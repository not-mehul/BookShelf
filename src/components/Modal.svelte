<script lang="ts" module>
  import { getContext, type Snippet } from 'svelte';

  const KEY = Symbol('modal');

  /** What the dialog's sticky bar shows: set by whatever is open in it. */
  export interface SheetBar {
    /** The title the bar shows once the content's own heading has scrolled away. */
    title: string;
    titleShown: boolean;
    /** Buttons beside Close (an entry's menu, say). */
    actions: Snippet | null;
    /** A Back button at the start of the bar. */
    back: (() => void) | null;
  }

  interface Ctx {
    settle: () => void;
    bar: SheetBar;
  }

  /**
   * Call during init in content that renders after an async load; call the
   * returned function once it is on screen, so focus lands on its title.
   */
  export function useModalFocus(): () => void {
    const ctx = getContext<Ctx | undefined>(KEY);
    return () => ctx?.settle();
  }

  /** The open dialog's bar, for content to fill in (call during init). */
  export function useSheetBar(): SheetBar | undefined {
    return getContext<Ctx | undefined>(KEY)?.bar;
  }

  /**
   * Show `title` in the bar while `heading` is scrolled out of view.
   * Use as `{@attach barTitle(bar, title)}` on the content's own heading.
   */
  export function barTitle(bar: SheetBar | undefined, title: string) {
    return (heading: HTMLElement) => {
      if (!bar) return;
      bar.title = title;
      const root = heading.closest('.modal-card');
      const seen = new IntersectionObserver(
        ([e]) => {
          // Out of view above the bar (not below the fold).
          if (e)
            bar.titleShown = !e.isIntersecting && e.boundingClientRect.top < (e.rootBounds?.top ?? 0) + 80;
        },
        { root, rootMargin: '-56px 0px 0px 0px' }
      );
      seen.observe(heading);
      return () => {
        seen.disconnect();
        bar.titleShown = false;
        bar.title = '';
      };
    };
  }
</script>

<script lang="ts">
  import { setContext, tick } from 'svelte';
  import { cubicIn } from 'svelte/easing';
  import { pushBackHandler } from '../platform/native';
  import Icon from './Icon.svelte';

  interface Props {
    /** Changes whenever the content is replaced (another dialog opened in its place). */
    contentKey: number;
    /**
     * On phones every dialog is a sheet rising from the bottom (style.md §8.11);
     * `full` ones (an entry, the add flow) take the whole height, so they don't
     * jump as their content changes. From 900px up, a centred modal.
     */
    size?: 'auto' | 'full';
    /** On a phone, rise from the bottom (forms, long lists); else a centred modal (style.md §8.10). */
    sheet?: boolean;
    onclose: () => void;
    children: Snippet;
  }

  let { contentKey, size = 'auto', sheet = true, onclose, children }: Props = $props();
  let dialog: HTMLDialogElement;
  let card: HTMLDivElement;
  let closeBtn: HTMLButtonElement;

  const bar = $state<SheetBar>({ title: '', titleShown: false, actions: null, back: null });
  // The bar is see-through over the top of the content, and solid once it scrolls.
  let scrolled = $state(false);

  // If the content didn't claim focus, land on its title (for screen readers),
  // or failing that on its first control. Never leave focus outside the card.
  // Focus on a heading from code shows no ring (it isn't a control).
  function settle() {
    void tick().then(() => {
      const active = document.activeElement;
      if (card && (!card.contains(active) || active === card || active === closeBtn)) {
        // Without scrolling: while the sheet is still rising, reaching for
        // the title would scroll the dialog and jolt the sheet.
        (
          card.querySelector<HTMLElement>('#modal-title') ??
          card.querySelector<HTMLElement>('input, textarea, select, button:not(.modal-close)')
        )?.focus({ preventScroll: true });
      }
    });
  }
  setContext<Ctx>(KEY, { settle, bar });

  // One native <dialog> for the whole session of dialogs: showModal() gives the
  // top layer, an inert background and Escape (`cancel`). Focus returns to
  // whatever opened the first one, and Android Back closes it.
  $effect(() => {
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlock = lockPageScroll();
    dialog.showModal();
    const release = pushBackHandler(() => onclose());
    return () => {
      release();
      if (dialog.open) dialog.close();
      unlock();
      if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    };
  });

  /**
   * Hold the page still behind the dialog. Hiding its overflow isn't enough
   * on a phone (a finger still scrolls it), so the page is pinned where it
   * was and put back on close. html.is-locked tells the floating bar to
   * ignore the jump.
   */
  function lockPageScroll() {
    const y = window.scrollY;
    const body = document.body.style;
    const was = { position: body.position, top: body.top, left: body.left, right: body.right };
    document.documentElement.classList.add('is-locked');
    Object.assign(body, { position: 'fixed', top: `-${y}px`, left: '0', right: '0' });
    return () => {
      Object.assign(body, was);
      window.scrollTo({ top: y, behavior: 'instant' });
      document.documentElement.classList.remove('is-locked');
    };
  }

  // Closing: the sheet slides back down (a centred modal sinks and fades) as
  // the backdrop clears. The dialog stays open until both have finished.
  const CLOSE_MS = 280;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function leaveBackdrop(_node: Element) {
    return {
      duration: calm() ? 0 : CLOSE_MS,
      css: (t: number) =>
        `background-color: color-mix(in srgb, var(--modal-backdrop) ${(t * 100).toFixed(1)}%, transparent)`
    };
  }
  function leaveCard(_node: Element) {
    const rising = sheet && matchMedia('(max-width: 899px)').matches;
    return {
      duration: calm() ? 0 : CLOSE_MS,
      easing: cubicIn,
      css: (t: number, u: number) =>
        rising
          ? `transform: translateY(${(u * 100).toFixed(2)}%)`
          : `opacity: ${t}; transform: translateY(${(u * 12).toFixed(2)}px) scale(${1 - u * 0.02})`
    };
  }

  $effect(() => {
    void contentKey;
    card.scrollTop = 0;
    scrolled = false;
    settle();
  });
</script>

<dialog
  bind:this={dialog}
  class="modal-dialog"
  class:is-sheet={sheet}
  class:is-full={size === 'full'}
  aria-labelledby="modal-title"
  out:leaveBackdrop
  onclick={(ev) => {
    // The dialog box fills the viewport; a click on it outside the card dismisses.
    if (ev.target === dialog) onclose();
  }}
  oncancel={(ev) => {
    ev.preventDefault();
    onclose();
  }}
>
  <div class="modal-card" bind:this={card} out:leaveCard onscroll={() => (scrolled = card.scrollTop > 4)}>
    <div class="sheet-bar" class:is-scrolled={scrolled} class:is-titled={bar.titleShown}>
      <div class="sheet-handle" aria-hidden="true"></div>
      {#if bar.back}
        <button type="button" class="btn-icon modal-back" aria-label="Back" onclick={bar.back}>
          <Icon name="chevronLeft" />
        </button>
      {/if}
      <div class="sheet-bar-title" aria-hidden="true">{bar.titleShown ? bar.title : ''}</div>
      {#if bar.actions}{@render bar.actions()}{/if}
      <button
        bind:this={closeBtn}
        type="button"
        class="btn-icon modal-close"
        aria-label="Close"
        onclick={onclose}
      >
        <Icon name="x" />
      </button>
    </div>
    {@render children()}
  </div>
</dialog>
