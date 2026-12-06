<script lang="ts">
  import { draftChanged } from 'dusk-dawn';
  import { untrack } from 'svelte';
  import { saveEntry } from '../../db/database';
  import { shelf } from '../../state/shelf.svelte';
  import { ui } from '../../state/ui.svelte';
  import { findEntryByTitle } from '../../util/entry-match';
  import { newEntry } from '../../util/new-entry';
  import type { SharePrefill } from '../../util/share-intake';
  import EntryPicker from '../EntryPicker.svelte';
  import Field from '../Field.svelte';
  import Icon from '../Icon.svelte';
  import ModalHead from '../ModalHead.svelte';

  interface Props {
    prefill?: SharePrefill;
    /** Pre-link the quote to this entry. */
    linkedEntryId?: string;
    /** From another app's link: where the quote is, and the reader's note on it. */
    extra?: { location?: string; notes?: string };
    onback: () => void;
  }

  let { prefill, linkedEntryId, extra, onback }: Props = $props();

  // Link to a book / film / show on the shelf: the one asked for, or the
  // shared source if it matches exactly one title. Fills author and source.
  const initial = untrack(() => {
    const candidates = shelf.entries.filter((e) => e.type !== 'quote');
    return (
      (linkedEntryId ? candidates.find((e) => e.id === linkedEntryId) : null) ??
      (prefill?.source ? findEntryByTitle(candidates, prefill.source) : null)
    );
  });
  // Closed half-filled, the draft goes with Undo, which brings it back here (style.md §8.12).
  const KEY = 'quote';
  const fresh = untrack(() => ({
    text: prefill?.quoteText || '',
    author: prefill?.author || initial?.creators?.[0] || '',
    source: prefill?.source || initial?.title || '',
    location: extra?.location || '',
    linked: initial?.id ?? null
  }));
  const start = ui.takeDraft<typeof fresh>(KEY) ?? fresh;
  let text = $state(start.text);
  let author = $state(start.author);
  let source = $state(start.source);
  let location = $state(start.location);
  let linked = $state<string | null>(start.linked);
  let saved = false;
  $effect(() => () => {
    const draft = { text, author, source, location, linked };
    if (saved || !draftChanged(fresh, draft)) return;
    const again = untrack(() => ({ prefill, linkedEntryId, quote: extra }));
    ui.discarded(KEY, draft, () => ui.openAdd({ startWith: 'quote', ...again }));
  });
  let saving = $state(false);

  async function submit(ev: SubmitEvent) {
    ev.preventDefault();
    const quoteText = text.trim();
    if (!quoteText) {
      document.getElementById('q-text')?.focus();
      return;
    }
    saving = true;
    saved = true;
    const entry = newEntry('quote', {
      title: quoteText.slice(0, 100),
      quoteText,
      creators: author.trim() ? [author.trim()] : [],
      source: source.trim(),
      linkedEntryId: linked,
      location: location.trim(),
      ...(extra?.notes?.trim() ? { notes: extra.notes.trim() } : {})
    });
    await saveEntry(entry);
    shelf.changed();
    ui.added(entry.id);
  }
</script>

<ModalHead eyebrow="Add to catalog" title="Add a quote" {onback} />

<form class="add-form" onsubmit={submit}>
  <Field label="Quote text" id="q-text" placeholder="The quote…" rows={5} bind:value={text} autofocus />
  <EntryPicker
    id="q-from"
    bind:value={linked}
    onselect={(entry) => {
      if (!entry) return;
      if (!author.trim()) author = entry.creators?.[0] || '';
      if (!source.trim()) source = entry.title;
    }}
  />
  <div class="modal-two-col">
    <Field label="Author" id="q-author" placeholder="e.g. George Orwell" bind:value={author} />
    <Field
      label="From"
      id="q-source"
      placeholder="e.g. 1984, Hamlet, or a person's name"
      bind:value={source}
    />
  </div>
  <Field label="Where in it" id="q-location" placeholder="e.g. p. 112 or 1:04:20" bind:value={location} />
  <div class="modal-actions add-form-actions" data-sheet-foot>
    <button type="submit" class="btn btn-primary" disabled={saving}><Icon name="plus" /> Add quote</button>
  </div>
</form>
