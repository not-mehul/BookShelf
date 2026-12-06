<script lang="ts">
  import { draftChanged } from 'dusk-dawn';
  import { untrack } from 'svelte';
  import { ui } from '../../state/ui.svelte';
  import { parseSeriesFromTitle } from '../../util/series';
  import { fetchThumbBlob } from '../../util/thumbs';
  import { splitList } from '../../util/text';
  import { TYPE_LABEL } from '../../util/labels';
  import { getEnglishTitle, isTmdbConfigured, tmdbNumber } from '../../api/tmdb';
  import type { CatalogEntry } from '../../types';
  import EntryPicker from '../EntryPicker.svelte';
  import Field from '../Field.svelte';
  import Icon from '../Icon.svelte';
  import ModalHead from '../ModalHead.svelte';

  interface Props {
    entry: CatalogEntry;
    onback: () => void;
    onsave: (change: (draft: CatalogEntry) => void | Promise<void>) => Promise<void>;
  }

  let { entry, onback, onsave }: Props = $props();
  const e = untrack(() => entry);
  let error = $state('');

  // Book / film / show fields. Series is suggested from the title until the
  // user sets (or clears) it.
  const series = e.series === undefined ? parseSeriesFromTitle(e.title) : e.series;
  // As the entry is now; an edit closed unsaved goes with Undo, which opens
  // it here again as it was left (style.md §8.12).
  const KEY = `edit:${e.id}`;
  const initial = {
    quoteText: e.quoteText || e.title,
    author: e.creators?.[0] || '',
    source: e.source || '',
    location: e.location || '',
    linkedEntryId: e.linkedEntryId ?? null,
    title: e.title,
    originalTitle: e.originalTitle || '',
    creators: (e.creators || []).join(', '),
    year: e.year != null ? String(e.year) : '',
    genres: (e.genres || []).join(', '),
    cover: e.thumbnailUrl || '',
    summary: e.summary || '',
    seriesName: series?.name || '',
    seriesPos: series?.position != null ? String(series.position) : ''
  };
  const start = ui.takeDraft<typeof initial>(KEY) ?? initial;

  // Quote fields
  let quoteText = $state(start.quoteText);
  let author = $state(start.author);
  let source = $state(start.source);
  let location = $state(start.location);
  let linkedEntryId = $state(start.linkedEntryId);

  let title = $state(start.title);
  let originalTitle = $state(start.originalTitle);
  // Films and shows from TMDB can fetch their English name.
  const canLookUp = (e.type === 'movie' || e.type === 'tv') && Boolean(tmdbNumber(e.sourceId));
  let lookingUp = $state(false);
  let lookupNote = $state('');

  async function useEnglishTitle() {
    lookingUp = true;
    lookupNote = '';
    try {
      if (!(await isTmdbConfigured())) {
        lookupNote = 'Add your TMDB key in Settings first.';
        return;
      }
      const english = await getEnglishTitle(e);
      if (!english) {
        lookupNote = 'TMDB has no English title for this one.';
      } else if (english === title.trim()) {
        lookupNote = 'This is already the English title.';
      } else {
        if (!originalTitle.trim()) originalTitle = title.trim();
        title = english;
      }
    } finally {
      lookingUp = false;
    }
  }
  let creators = $state(start.creators);
  let year = $state(start.year);
  let genres = $state(start.genres);
  let cover = $state(start.cover);
  let summary = $state(start.summary);
  let seriesName = $state(start.seriesName);
  let seriesPos = $state(start.seriesPos);

  let saved = false;
  $effect(() => () => {
    // Read only what this kind of entry shows.
    const draft =
      e.type === 'quote'
        ? { ...initial, quoteText, author, source, location, linkedEntryId }
        : {
            ...initial,
            title,
            originalTitle,
            creators,
            year,
            genres,
            cover,
            summary,
            seriesName,
            seriesPos
          };
    if (saved || !draftChanged(initial, draft)) return;
    ui.discarded(KEY, draft, () => ui.open({ kind: 'entry', id: e.id, edit: true }));
  });

  async function submit(ev: SubmitEvent) {
    ev.preventDefault();
    error = '';
    if (e.type === 'quote') {
      const text = quoteText.trim();
      if (!text) {
        error = 'Quote text is required.';
        return;
      }
      saved = true;
      await onsave((d) => {
        d.quoteText = text;
        d.title = text.slice(0, 100);
        d.creators = author.trim() ? [author.trim()] : [];
        d.source = source.trim();
        d.location = location.trim();
        d.linkedEntryId = linkedEntryId;
      });
      return;
    }
    const t = title.trim();
    if (!t) {
      error = 'A title is required.';
      document.getElementById('e-title')?.focus();
      return;
    }
    const yearNum = parseInt(year, 10);
    const newCover = cover.trim() || null;
    const sName = seriesName.trim();
    const sPos = parseFloat(seriesPos);
    saved = true;
    await onsave(async (d) => {
      if (newCover && newCover !== d.thumbnailUrl) {
        d.thumbnailBlob = await fetchThumbBlob(newCover);
      } else if (!newCover) {
        d.thumbnailBlob = null;
      }
      d.title = t;
      const orig = originalTitle.trim();
      d.originalTitle = orig && orig !== t ? orig : null;
      d.creators = splitList(creators);
      d.year = Number.isFinite(yearNum) ? yearNum : null;
      d.genres = splitList(genres);
      d.thumbnailUrl = newCover;
      d.summary = summary.trim();
      d.series = sName ? { name: sName, position: Number.isFinite(sPos) ? sPos : null } : null;
    });
  }
</script>

<ModalHead eyebrow="Edit" title="Edit {TYPE_LABEL[e.type].toLowerCase()}" {onback} />

<form class="add-form" onsubmit={submit}>
  {#if e.type === 'quote'}
    <Field
      label="Quote text"
      id="e-text"
      placeholder="The quote…"
      rows={5}
      bind:value={quoteText}
      autofocus
    />
    <EntryPicker
      id="e-from"
      bind:value={linkedEntryId}
      onselect={(linked) => {
        if (!linked) return;
        if (!author.trim()) author = linked.creators?.[0] || '';
        if (!source.trim()) source = linked.title;
      }}
    />
    <div class="modal-two-col">
      <Field label="Author" id="e-author" placeholder="e.g. George Orwell" bind:value={author} />
      <Field label="From" id="e-source" placeholder="e.g. 1984" bind:value={source} />
    </div>
    <Field label="Where in it" id="e-location" placeholder="e.g. p. 112 or 1:04:20" bind:value={location} />
  {:else}
    <Field label="Title" id="e-title" placeholder="Required" bind:value={title} autofocus />
    {#if e.type !== 'book'}
      <Field
        label="Original title"
        id="e-original"
        placeholder="If it isn't in English"
        bind:value={originalTitle}
      />
      {#if canLookUp}
        <button type="button" class="edit-text-link" disabled={lookingUp} onclick={useEnglishTitle}
          >{lookingUp ? 'Looking it up…' : 'Use the English title from TMDB'}</button
        >
      {/if}
      {#if lookupNote}<p class="t-hint edit-note" role="status">{lookupNote}</p>{/if}
    {/if}
    <Field
      label={e.type === 'book' ? 'Author(s)' : 'Director / Creator(s)'}
      id="e-creators"
      placeholder="Comma-separated"
      bind:value={creators}
    />
    <div class="modal-two-col">
      <Field
        label="Year"
        id="e-year"
        placeholder="e.g. 2021"
        type="number"
        inputmode="numeric"
        bind:value={year}
      />
      <Field label="Genres" id="e-genres" placeholder="Comma-separated" bind:value={genres} />
    </div>
    <div class="modal-two-col">
      <Field label="Series" id="e-series" placeholder="e.g. The Expanse" bind:value={seriesName} />
      <Field
        label="Number in series"
        id="e-series-pos"
        placeholder="e.g. 3"
        type="number"
        step="any"
        min="0"
        inputmode="decimal"
        bind:value={seriesPos}
      />
    </div>
    <Field label="Cover image URL" id="e-cover" placeholder="https://…" type="url" bind:value={cover} />
    <Field label="Summary" id="e-summary" placeholder="Optional" rows={3} bind:value={summary} />
  {/if}
  {#if error}
    <div class="msg-error">{error}</div>
  {/if}
  <div class="modal-actions add-form-actions" data-sheet-foot>
    <button type="submit" class="btn btn-primary"><Icon name="check" /> Save changes</button>
  </div>
</form>

<style>
  .edit-text-link {
    display: block;
    margin: calc(-1 * var(--space-2)) 0 1.25rem;
    padding: 0;
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 0.875rem;
    color: var(--text-dim);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .edit-note {
    margin: calc(-1 * var(--space-2)) 0 1.25rem;
  }
  .edit-text-link:hover:not(:disabled) {
    color: var(--text-heading);
  }
</style>
