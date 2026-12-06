<script lang="ts">
  import { draftChanged } from 'dusk-dawn';
  import { untrack } from 'svelte';
  import { saveEntry } from '../../db/database';
  import { shelf } from '../../state/shelf.svelte';
  import { ui } from '../../state/ui.svelte';
  import { TYPE_NOUN } from '../../util/labels';
  import { newEntry } from '../../util/new-entry';
  import { parseSeriesFromTitle } from '../../util/series';
  import { splitList } from '../../util/text';
  import { fetchThumbBlob } from '../../util/thumbs';
  import type { EntryType } from '../../types';
  import Field from '../Field.svelte';
  import Icon from '../Icon.svelte';
  import ModalHead from '../ModalHead.svelte';

  interface Props {
    type: Exclude<EntryType, 'quote'>;
    onback: () => void;
  }

  let { type, onback }: Props = $props();
  // Closed half-filled, the draft goes with Undo, which brings it back here (style.md §8.12).
  const key = untrack(() => `manual:${type}`);
  const blank = { title: '', creators: '', year: '', genres: '', cover: '', summary: '' };
  const start = ui.takeDraft<typeof blank>(key) ?? blank;
  let title = $state(start.title);
  let creators = $state(start.creators);
  let year = $state(start.year);
  let genres = $state(start.genres);
  let cover = $state(start.cover);
  let summary = $state(start.summary);
  let saved = false;
  $effect(() => () => {
    const draft = { title, creators, year, genres, cover, summary };
    if (saved || !draftChanged(blank, draft)) return;
    const again = untrack(() => type);
    ui.discarded(key, draft, () => ui.openAdd({ startWith: 'manual', searchType: again }));
  });
  let error = $state('');
  let saving = $state(false);

  async function submit(ev: SubmitEvent) {
    ev.preventDefault();
    error = '';
    const t = title.trim();
    if (!t) {
      error = 'A title is required.';
      document.getElementById('m-title')?.focus();
      return;
    }
    saving = true;
    saved = true;
    const yearNum = parseInt(year, 10);
    const coverUrl = cover.trim() || null;
    const entry = newEntry(type, {
      title: t,
      creators: splitList(creators),
      year: Number.isFinite(yearNum) ? yearNum : null,
      summary: summary.trim(),
      genres: splitList(genres),
      pageCount: null,
      isbn: null,
      detailUrl: null,
      series: parseSeriesFromTitle(t),
      thumbnailUrl: coverUrl,
      thumbnailBlob: coverUrl ? await fetchThumbBlob(coverUrl) : null
    });
    await saveEntry(entry);
    shelf.changed();
    ui.added(entry.id);
  }
</script>

<ModalHead eyebrow="Enter by hand" title="Add a {TYPE_NOUN[type]}" {onback} />

<form class="add-form" onsubmit={submit}>
  <Field label="Title" id="m-title" placeholder="Required" bind:value={title} autofocus />
  <Field
    label={type === 'book' ? 'Author(s)' : 'Director / Creator(s)'}
    id="m-creators"
    placeholder="Comma-separated"
    bind:value={creators}
  />
  <div class="modal-two-col">
    <Field
      label="Year"
      id="m-year"
      placeholder="e.g. 2021"
      type="number"
      inputmode="numeric"
      bind:value={year}
    />
    <Field label="Genres" id="m-genres" placeholder="Comma-separated" bind:value={genres} />
  </div>
  <Field
    label="Cover image URL"
    id="m-cover"
    placeholder="Optional — https://…"
    type="url"
    bind:value={cover}
  />
  <Field label="Summary" id="m-summary" placeholder="Optional" rows={3} bind:value={summary} />
  {#if error}
    <div class="msg-error">{error}</div>
  {/if}
  <div class="modal-actions add-form-actions" data-sheet-foot>
    <button type="submit" class="btn btn-primary" disabled={saving}
      ><Icon name="plus" /> Add to catalog</button
    >
  </div>
</form>
