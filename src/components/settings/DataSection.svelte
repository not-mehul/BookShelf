<script lang="ts">
  import { RestorePreview, WavyProgress, type RestoreRow } from 'dusk-dawn';
  import { readBackup, restoreBackup, type Backup } from '../../export/json';
  import { importCatalogExport, type CatalogSource } from '../../export/catalog-import';
  import { shelf } from '../../state/shelf.svelte';
  import { messageOf } from '../../util/errors';
  import { lacksMatch } from '../../api/match';
  import { refreshTodo } from '../../api/refresh';
  import { findDuplicates, markNotDuplicates, mergeDuplicate } from '../../util/duplicates';
  import { plural, TYPE_NOUN } from '../../util/labels';
  import { ui } from '../../state/ui.svelte';
  import type { EntryType } from '../../types';
  import Modal from '../Modal.svelte';
  import ModalHead from '../ModalHead.svelte';

  // Restore, import, refresh and tidy: one settings row each (style.md §8.17).
  let notice = $state<{ text: string; kind: 'ok' | 'err' } | null>(null);
  let busy = $state<'json' | 'catalog' | null>(null);
  let catalogInput = $state<HTMLInputElement>();
  let jsonInput = $state<HTMLInputElement>();

  // Inline status line (the Android WebView has no window.alert).
  const say = (text: string, kind: 'ok' | 'err' = 'ok') => (notice = { text, kind });

  // A chosen backup is read and shown beside the shelf first; nothing
  // changes until Merge or Replace (style.md §8.27).
  let pending = $state.raw<{ backup: Backup; made: string; rows: RestoreRow[] } | null>(null);
  const KINDS: [EntryType, string][] = [
    ['book', 'Books'],
    ['movie', 'Films'],
    ['tv', 'Shows'],
    ['quote', 'Quotes']
  ];
  async function restore(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const backup = readBackup(await file.text());
      const when = new Date(backup.savedAt ?? file.lastModified);
      const made = `Saved on ${when.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} at ${when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
      const count = (list: readonly { type: EntryType }[], type: EntryType) =>
        list.filter((e) => e.type === type).length;
      const rows: RestoreRow[] = [
        { label: 'Entries', here: shelf.entries.length, backup: backup.records.length },
        ...KINDS.map(([type, label]) => ({
          label,
          here: count(shelf.entries, type),
          backup: count(backup.records, type)
        }))
      ];
      pending = { backup, made, rows };
    } catch (err) {
      say('Import failed: ' + messageOf(err), 'err');
    }
  }
  async function confirmRestore(mode: 'merge' | 'replace') {
    if (!pending) return;
    const { backup } = pending;
    busy = 'json';
    try {
      const r = await restoreBackup(backup, mode);
      const skipped = backup.skippedInvalid
        ? `, left out ${backup.skippedInvalid} that couldn’t be read`
        : '';
      const gone = r.removed ? `, removed ${r.removed} not in it` : '';
      say(`Imported ${backup.records.length} entries${skipped}${gone}.`);
      shelf.changed();
    } catch (err) {
      say('Import failed: ' + messageOf(err), 'err');
    } finally {
      busy = null;
      pending = null;
    }
  }

  const SOURCE_NAME: Record<CatalogSource, string> = {
    goodreads: 'Goodreads',
    storygraph: 'StoryGraph',
    letterboxd: 'Letterboxd'
  };

  // Goodreads or StoryGraph's CSV, or Letterboxd's zip (or the CSVs inside it).
  async function importCatalog(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    if (!files.length) return;
    busy = 'catalog';
    try {
      const r = await importCatalogExport(files);
      const parts = [r.added === 1 ? '1 new entry' : `${r.added} new entries`];
      if (r.updated) parts.push(`${r.updated} already here filled in`);
      if (r.unchanged) parts.push(`${r.unchanged} already here as they were`);
      const covers = r.added ? ' Library refresh, below, finds their covers and details.' : '';
      say(`From ${SOURCE_NAME[r.source]}: ${parts.join(', ')}.${covers}`);
      shelf.changed();
    } catch (err) {
      say('Import failed: ' + messageOf(err), 'err');
    } finally {
      busy = null;
      input.value = '';
    }
  }

  // Covers, synopses and details missing anywhere on the shelf.
  const lacking = $derived(refreshTodo(shelf.entries).length);

  // Likely copies of one thing, to merge or keep apart.
  let reviewing = $state(false);
  let dismissedNow = $state(0);
  const pairs = $derived((void dismissedNow, findDuplicates(shelf.entries)));
  async function merge(keepId: string, dropId: string, title: string) {
    try {
      await mergeDuplicate(keepId, dropId);
      shelf.changed();
      ui.notify(`Merged the two copies of ${title}.`, 'success');
    } catch (err) {
      say('Merge failed: ' + messageOf(err), 'err');
    }
  }
  function keepBoth(a: string, b: string) {
    markNotDuplicates(a, b);
    dismissedNow++;
  }
  const describe = (e: import('../../types').CatalogEntry) =>
    [TYPE_NOUN[e.type], e.creators?.[0], e.year, lacksMatch(e) ? 'not matched' : 'matched']
      .filter(Boolean)
      .join(' · ');
</script>

{#snippet row(label: string, hint: string, action: string, run: () => void, working = false)}
  <div class="settings-row">
    <div class="settings-row-text">
      <span class="settings-row-title">{label}</span>
      <span class="settings-row-hint">{hint}</span>
      <!-- Long work shows it is going, with the button saying what (style.md §8.21). -->
      {#if working}<WavyProgress label={action} />{/if}
    </div>
    <button type="button" class="btn btn-muted btn-sm" disabled={busy !== null} onclick={run}>{action}</button
    >
  </div>
{/snippet}

<h2 class="t-section-label" id="set-data">Your data</h2>
<input
  bind:this={jsonInput}
  type="file"
  accept=".json,application/json"
  hidden
  onchange={(ev) => restore(ev.currentTarget)}
/>
<input
  bind:this={catalogInput}
  type="file"
  accept=".csv,text/csv,.zip,application/zip"
  multiple
  hidden
  onchange={(ev) => importCatalog(ev.currentTarget)}
/>
<!-- Settings rows (style.md §8.17): what it is and a hint, the action on the right. -->
<div class="panel settings-group" role="group" aria-labelledby="set-data">
  {@render row(
    'Restore a backup',
    'A BookShelf backup file. Restoring the same file again never duplicates entries.',
    busy === 'json' ? 'Restoring…' : 'Restore',
    () => jsonInput?.click(),
    busy === 'json'
  )}
  {@render row(
    'Import from Goodreads, StoryGraph or Letterboxd',
    'Pick the CSV, or Letterboxd’s zip as it is. Anything already here only gains what it was missing.',
    busy === 'catalog' ? 'Importing…' : 'Import',
    () => catalogInput?.click(),
    busy === 'catalog'
  )}
  {@render row(
    'Library refresh',
    lacking
      ? `${plural(lacking, 'entry is', 'entries are')} missing a cover, synopsis or details. Find matches and choose what to fill in.`
      : 'Everything on the shelf has its cover, synopsis and details.',
    'Refresh',
    () => ui.open({ kind: 'refresh' })
  )}
  <div class="settings-row">
    <div class="settings-row-text">
      <span class="settings-row-title">Duplicate check</span>
      <span class="settings-row-hint">
        {pairs.length
          ? `${plural(pairs.length, 'pair looks', 'pairs look')} like the same thing twice.`
          : 'No copies of the same thing found.'}
      </span>
    </div>
    <button
      type="button"
      class="btn btn-muted btn-sm"
      disabled={busy !== null || !pairs.length}
      aria-expanded={reviewing}
      onclick={() => (reviewing = !reviewing)}>{reviewing ? 'Done' : 'Review'}</button
    >
  </div>
  {#if reviewing && pairs.length}
    <ul class="dup-list" aria-label="Likely duplicates">
      {#each pairs as [keep, drop] (keep.id + drop.id)}
        <li class="dup-pair">
          <div class="dup-title">{keep.title}</div>
          <div class="field-hint">Keeps: {describe(keep)}</div>
          <div class="field-hint">
            Folds in: {describe(drop)}{drop.title !== keep.title ? ` (“${drop.title}”)` : ''}
          </div>
          <div class="dup-actions">
            <button type="button" class="btn btn-muted btn-sm" onclick={() => keepBoth(keep.id, drop.id)}
              >Keep both</button
            >
            <button
              type="button"
              class="btn btn-primary btn-sm"
              aria-label="Merge the two copies of {keep.title}"
              onclick={() => void merge(keep.id, drop.id, keep.title)}>Merge</button
            >
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>
<div
  class="settings-notice {notice ? `settings-notice-${notice.kind}` : ''}"
  role="status"
  aria-live="polite"
>
  {notice?.text ?? ''}
</div>

{#if pending}
  <Modal contentKey={0} sheet={false} onclose={() => busy !== 'json' && (pending = null)}>
    <ModalHead eyebrow="Your data" title="Restore this backup?" />
    <div class="restore-body">
      <RestorePreview
        made={pending.made}
        rows={pending.rows}
        busy={busy === 'json'}
        labels={{
          what: 'What',
          here: 'This phone',
          backup: 'Backup',
          mode: 'This phone already has some of it',
          merge: 'Merge',
          replace: 'Replace',
          mergeHint: 'Adds what the backup has and keeps what only this phone has.',
          replaceHint: 'Leaves only what the backup has. Everything else on this phone is deleted.',
          cancel: 'Cancel'
        }}
        onconfirm={confirmRestore}
        oncancel={() => (pending = null)}
      />
    </div>
  </Modal>
{/if}

<style>
  .restore-body {
    padding: 0 2rem var(--space-5);
  }
  @media (max-width: 639px) {
    .restore-body {
      padding: 0 1.25rem var(--space-5);
    }
  }
  .dup-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .dup-pair {
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--border-faint);
  }
  .dup-title {
    font-family: var(--font-serif);
    font-size: 1rem;
    color: var(--text-heading);
  }
  .dup-pair .field-hint {
    margin: var(--space-1) 0 0;
  }
  .dup-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
</style>
