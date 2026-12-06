// Which dialog is open. One at a time: opening another replaces it.

import { navigate } from 'dusk-dawn';
import type { SharePrefill } from '../util/share-intake';
import type { EntryStatus, EntryType } from '../types';

/** What a link from another app knows about the book (style.md §14.1). */
export interface AddSeed {
  status?: EntryStatus;
  /** When it was finished (ISO, local noon), if the sender said. */
  finishedAt?: string;
  /** The sender's note on the book, for the entry's notes. */
  notes?: string;
}

export interface AddOptions {
  /** Text shared into the app: prefills the quote form and the search query. */
  prefill?: SharePrefill;
  /** Skip the medium picker: the quote form, or a search (or the hand-entry form) for `searchType`. */
  startWith?: 'quote' | 'search' | 'manual';
  searchType?: Exclude<EntryType, 'quote'>;
  /** Pre-link a new quote to this entry. */
  linkedEntryId?: string;
  /** A quote from another app: where in the work it is ("Chapter 3", "p. 112"), and the reader's note on it. */
  quote?: { location?: string; notes?: string };
  /** Status for the entry the search adds. */
  seed?: AddSeed;
}

export type Modal =
  | { kind: 'entry'; id: string; edit?: boolean }
  | { kind: 'add'; options: AddOptions }
  | { kind: 'refresh' }
  | { kind: 'stats' }
  | { kind: 'queue' }
  | { kind: 'bulk'; ids: string[] }
  | { kind: 'share'; id: string };

export type ToastKind = 'success' | 'error' | 'info' | 'celebrate';

export interface ToastAction {
  label: string;
  run: () => void;
  /** Called when the toast goes away without the action being taken. */
  dismissed?: () => void;
}

export interface Toast {
  message: string;
  kind: ToastKind;
  key: number;
  action?: ToastAction;
  /** Fading out. */
  leaving?: boolean;
}

/** How long a toast stays (style.md §8.12): longer when it offers an action. */
export const TOAST_MS = 4000;
export const TOAST_ACTION_MS = 6000;
/** --dur-exit */
const TOAST_EXIT_MS = 160;

class UiState {
  modal = $state.raw<Modal | null>(null);
  /** Bumps on every open, so reopening the same kind of dialog starts fresh. */
  modalKey = $state(0);

  open(modal: Modal): void {
    this.modal = modal;
    this.modalKey++;
  }

  openEntry(id: string): void {
    this.open({ kind: 'entry', id });
  }

  openAdd(options: AddOptions = {}): void {
    this.open({ kind: 'add', options });
  }

  close(): void {
    this.modal = null;
  }

  /** Just added: the shelf shows it once its dialog has gone (style.md §11.2). */
  fresh = $state<string | null>(null);

  /** A new entry saved: open it, and mark it for the shelf to scroll to and light. */
  added(id: string): void {
    this.fresh = id;
    this.openEntry(id);
  }

  // ── Settings: a screen of its own (style.md §8.17) ─────────────

  settingsOpen = $state(false);

  /** Opens Settings over the library, closing any dialog; it slides in (style.md §11.2). */
  openSettings(): void {
    void navigate(this.modal ? 'none' : 'forward', () => {
      this.modal = null;
      this.settingsOpen = true;
    });
  }

  /** Back to the library, as it was left, sliding back. */
  closeSettings(): void {
    if (!this.settingsOpen) return;
    void navigate('back', () => (this.settingsOpen = false));
  }

  // ── Toast ─────────────────────────────────────────────────────

  toast = $state.raw<Toast | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private toastKey = 0;

  /** Shows one toast, replacing any current one. */
  notify(message: string, kind: ToastKind = 'info', action?: ToastAction): void {
    if (!this.toast?.leaving) this.toast?.action?.dismissed?.();
    this.toast = { message, kind, key: ++this.toastKey, action };
    this.resumeToast();
  }

  // ── Half-filled forms (style.md §8.12) ────────────────────────

  private drafts = new Map<string, unknown>();

  /**
   * A form closed with something typed and not saved: it goes, with Undo,
   * which keeps the draft for the form to take and reopens it.
   */
  discarded(key: string, draft: unknown, reopen: () => void): void {
    this.notify('Discarded your draft.', 'success', {
      label: 'Undo',
      run: () => {
        this.drafts.set(key, draft);
        reopen();
      }
    });
  }

  /** The draft Undo brought back for this form, once. */
  takeDraft<T>(key: string): T | undefined {
    const draft = this.drafts.get(key) as T | undefined;
    this.drafts.delete(key);
    return draft;
  }

  /** Holds the toast on screen while it is touched or hovered. */
  pauseToast(): void {
    clearTimeout(this.toastTimer);
  }

  resumeToast(): void {
    clearTimeout(this.toastTimer);
    const toast = this.toast;
    if (!toast || toast.leaving) return;
    this.toastTimer = setTimeout(
      () => this.dismissToast(toast.key),
      toast.action ? TOAST_ACTION_MS : TOAST_MS
    );
  }

  dismissToast(key: number): void {
    const toast = this.toast;
    if (toast?.key !== key || toast.leaving) return;
    clearTimeout(this.toastTimer);
    toast.action?.dismissed?.();
    this.toast = { ...toast, action: undefined, leaving: true };
    setTimeout(() => {
      if (this.toast?.key === key) this.toast = null;
    }, TOAST_EXIT_MS);
  }

  /** Runs the toast's action and closes it. */
  actOnToast(): void {
    const toast = this.toast;
    if (!toast?.action) return;
    clearTimeout(this.toastTimer);
    this.toast = null;
    toast.action.run();
  }
}

export const ui = new UiState();
