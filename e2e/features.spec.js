// Shelf features, against e2e/fixtures/shelf.json imported through Settings.
import { test, expect } from './app-test.js';
import { installFakeShell } from './fake-shell.js';

/** A library card by its exact title (quotes can mention titles too). */
const card = (page, title) =>
  page
    .locator('.entry-card')
    .filter({ has: page.locator('.entry-title', { hasText: new RegExp(`^${title}$`) }) });

async function importFixture(page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('input[type=file][accept*="json"]').setInputFiles('e2e/fixtures/shelf.json');
  // The backup is shown beside the shelf first (style.md §8.27).
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(page.getByText('Imported 7 entries')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
}

test.describe('on the shelf', () => {
  test.beforeEach(async ({ page }) => {
    page.__errors = [];
    page.on('pageerror', (e) => page.__errors.push(e.message));
    await page.goto('/index.html');
    await importFixture(page);
  });
  test.afterEach(async ({ page }) => expect(page.__errors).toEqual([]));

  test('half-star rating via keyboard shows on the card', async ({ page }) => {
    await card(page, "Rocannon's World").click();
    const slider = page.getByRole('slider', { name: 'Rating', exact: true });
    await expect(slider).toHaveAttribute('aria-valuenow', '3');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', '3.5 of 5 stars');
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog')).toHaveCount(0);
    await expect(card(page, "Rocannon's World").getByRole('img', { name: '3.5 of 5 stars' })).toBeVisible();
  });

  test('journal: status starts and finishes a book, and the year in review counts it', async ({ page }) => {
    await expect(page.locator('.shelf-line')).toContainText('Light is the left hand of darkness');

    await card(page, 'The Hobbit').click();
    const dialog = page.locator('dialog[open]');
    const status = dialog.getByRole('radiogroup', { name: 'Status' });
    await expect(status.getByRole('radio', { name: 'Wishlist' })).toHaveAttribute('aria-checked', 'true');
    // Starting stamps today; the book's dates are one span on one calendar.
    await status.getByRole('radio', { name: 'Reading' }).click();
    await expect(status.getByRole('radio', { name: 'Reading' })).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.locator('#journal-span')).toHaveAttribute('data-value', /\d{4}-\d{2}-\d{2}/);
    await expect(dialog.locator('#journal-span')).toHaveAttribute('data-end', '');

    await status.getByRole('radio', { name: 'Finished' }).click();
    await expect(dialog.locator('.journal')).toContainText('Started and finished on the same day.');
    await expect(dialog.getByRole('button', { name: 'Read again' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(card(page, 'The Hobbit').locator('.entry-status-chip')).toHaveText('Finished');

    await page.getByRole('button', { name: 'More library actions' }).click();

    await page.getByRole('button', { name: 'Stats', exact: true }).click();
    await expect(dialog.locator('.stats-grid').first()).toContainText('290');
    await expect(dialog.locator('.stats-undated')).toContainText(
      '2 entries were finished before BookShelf kept dates'
    );
    // No reading goal: Statistics only reports what was logged.
    await expect(dialog.getByRole('button', { name: 'Set a goal' })).toHaveCount(0);
    await expect(dialog.locator('.stats-highlight')).toContainText(['Longest book']);
  });

  test('the library remembers its tab and sort, and / focuses the filter', async ({ page }) => {
    await page.getByRole('tab', { name: 'Books' }).click();
    await page.getByRole('combobox', { name: 'Sort by' }).click();
    await page.getByRole('option', { name: 'Title' }).click();
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Books' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('combobox', { name: 'Sort by' })).toHaveText('Title');
    await page.keyboard.press('/');
    await expect(page.getByRole('searchbox', { name: 'Filter library' })).toBeFocused();
    await page.keyboard.type('hob');
    await expect(page.locator('.entry-card')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('searchbox', { name: 'Filter library' })).toHaveValue('');
  });

  test('quotes link to their book, both ways', async ({ page }) => {
    await card(page, 'The Left Hand of Darkness').click();
    const quote = page.locator('dialog[open] .linked-quote');
    await expect(quote).toContainText('Light is the left hand of darkness');
    await expect(quote).toContainText('p. 233');
    await quote.click();
    await page.locator('dialog[open] .quote-from-link').click();
    await expect(page.locator('dialog[open] #modal-title')).toHaveText('The Left Hand of Darkness');

    // "Add a quote" opens the quote form already linked to this book.
    await page.getByRole('button', { name: 'Add a quote' }).click();
    await expect(page.locator('dialog[open] .picker-chip-title')).toContainText('The Left Hand of Darkness');
    await expect(page.locator('#q-source')).toHaveValue('The Left Hand of Darkness');
  });

  test('series section shows the order and what comes next', async ({ page }) => {
    await card(page, 'The Left Hand of Darkness').click();
    const items = page.locator('dialog[open] .series-item .series-title');
    await expect(items).toHaveText(["Rocannon's World", 'The Left Hand of Darkness', 'The Dispossessed']);
    await expect(page.locator('dialog[open] .series-next')).toHaveText('Next: #5 The Dispossessed');
    await page.keyboard.press('Escape');
    await page.getByRole('combobox', { name: 'Sort by' }).click();
    await page.getByRole('option', { name: 'Series' }).click();
    const titles = await page.locator('.entry-title').allTextContents();
    expect(titles.slice(0, 3)).toEqual(["Rocannon's World", 'The Left Hand of Darkness', 'The Dispossessed']);
  });

  test('queue: reorder persists, and pick-for-me respects filters', async ({ page }) => {
    const openQueue = async () => {
      await page.getByRole('button', { name: 'More library actions' }).click();
      await page.getByRole('button', { name: 'Queue', exact: true }).click();
    };
    const order = () => page.locator('dialog[open] .queue-title').allTextContents();
    await openQueue();
    await expect.poll(order).toEqual(['The Hobbit', 'The Dispossessed', 'Arrival']);
    // The move buttons are for the keyboard: they show once focused.
    await page.getByRole('button', { name: 'Move The Hobbit down' }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(order).toEqual(['The Dispossessed', 'The Hobbit', 'Arrival']);
    // Keyboard on the drag handle.
    await page.getByRole('button', { name: /^Reorder Arrival/ }).focus();
    await page.keyboard.press('ArrowUp');
    await expect.poll(order).toEqual(['The Dispossessed', 'Arrival', 'The Hobbit']);
    await page.keyboard.press('Escape');
    await openQueue();
    await expect.poll(order).toEqual(['The Dispossessed', 'Arrival', 'The Hobbit']);

    await page.locator('dialog[open]').getByRole('radio', { name: 'Movies' }).click();
    await page.getByRole('button', { name: 'Pick for me' }).click();
    await expect(page.locator('.queue-pick-title')).toHaveText('Arrival');
  });

  test('bulk select: tag several entries, then delete them', async ({ page }) => {
    await page.getByRole('button', { name: 'More library actions' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Select entries' }).click();
    await card(page, 'Arrival').click();
    await card(page, 'The Hobbit').click();
    await expect(card(page, 'Arrival')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.select-count')).toHaveText('2 selected');
    await page.getByRole('button', { name: 'Edit…' }).click();
    await page.getByLabel('Add tag').fill('Weekend');
    await page.getByRole('button', { name: 'Apply to 2' }).click();
    await page.locator('.lib-tags-row .chip', { hasText: 'Weekend' }).click();
    await expect(page.locator('.entry-card')).toHaveCount(2);

    // Deleting offers an undo instead of asking first.
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.locator('.lib-count')).toContainText('5 entries');
    await expect(page.locator('.select-bar')).toBeHidden();
    await expect(page.locator('#toast')).toContainText('Deleted 2 entries.');
    await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.lib-count')).toContainText('7 entries');
  });

  test('TV seasons: up next, mark a season watched', async ({ page }) => {
    await expect(page.locator('.up-next-ep')).toHaveText('Season 1');
    await page.getByRole('button', { name: 'Mark season 1 of Severance watched' }).click();
    // Season 2 hasn't aired: Up next says when it does.
    await expect(page.locator('.up-next-ep')).toHaveText('Season 2');
    await expect(page.locator('.up-next-when')).toHaveText(/^airs Jan 17, 2099$/);

    await card(page, 'Severance').click();
    const section = page.locator('dialog[open] .seasons-section');
    await expect(section.locator('.seasons-summary')).toHaveText(
      '1 of 1 season watched · season 2 is coming'
    );
    await expect(section.getByRole('button', { name: /Season 1/ })).toHaveAttribute('aria-pressed', 'true');
    // Unaired seasons can't be marked; specials aren't listed.
    await expect(section.getByRole('button', { name: /Season 2/ })).toBeDisabled();
    await expect(section).not.toContainText('Specials');
    await section.getByRole('button', { name: /Season 1/ }).click();
    await expect(section.locator('.seasons-summary')).toHaveText('0 of 1 season watched · next up: season 1');
  });

  test('share cards render in every format and theme', async ({ page }) => {
    await card(page, 'The Left Hand of Darkness').click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Actions for this entry' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Share' }).click();
    const preview = page.locator('.share-card-preview');
    const size = () => preview.evaluate((img) => `${img.naturalWidth}x${img.naturalHeight}`);
    await expect.poll(size).toBe('1080x1350');
    await page.locator('.share-card-controls button', { hasText: 'Story' }).click();
    await expect.poll(size).toBe('1080x1920');
    await page.locator('.share-card-controls button', { hasText: 'Square' }).click();
    await expect.poll(size).toBe('1080x1080');
    await expect(page.getByRole('button', { name: 'Share image' })).toBeEnabled();
    // Dusk vs Dawn produce visibly different images.
    const pixel = () =>
      preview.evaluate(async (img) => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return Array.from(g.getImageData(10, 10, 1, 1).data.slice(0, 3)).reduce((a, b) => a + b, 0);
      });
    const dusk = await pixel();
    await page.locator('.share-card-controls button', { hasText: 'Dawn' }).click();
    await expect.poll(pixel).toBeGreaterThan(dusk + 300);
  });
});

test.describe('in the Android shell', () => {
  test('share image goes to the native share sheet as a PNG', async ({ page }) => {
    await page.addInitScript(installFakeShell, {});
    await page.goto('/index.html');
    await importFixture(page);
    await page.getByRole('tab', { name: 'Quotes' }).click();
    await page.locator('.quote-card').first().click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Actions for this entry' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Share' }).click();
    await expect(page.locator('.share-card-preview')).toHaveAttribute('src', /^blob:/);
    await expect(page.getByRole('button', { name: 'Save image' })).toHaveCount(0); // no downloads in the app
    await page.getByRole('button', { name: 'Share image' }).click();
    const shareCall = () => page.evaluate(() => window.__sent.find((m) => m.method === 'shareFile'));
    await expect.poll(shareCall).toBeTruthy();
    const call = await shareCall();
    expect(call.params.mime).toBe('image/png');
    expect(call.params.filename).toMatch(/card\.png$/);
    expect(call.params.base64.startsWith('iVBORw0KGgo')).toBe(true); // PNG signature
  });

  test('new-episode alerts ask for permission, and revert if refused', async ({ page }) => {
    await page.addInitScript(installFakeShell, { notificationsAllowed: false });
    await page.goto('/index.html');
    await importFixture(page);
    await card(page, 'Severance').click();
    const toggle = page.getByRole('switch', { name: /New-episode alerts/ });
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(page.locator('.remind-note')).toContainText('Notifications are off');
  });

  test('new-episode alerts, when allowed, schedule reminders natively', async ({ page }) => {
    await page.addInitScript(installFakeShell, { notificationsAllowed: true });
    await page.goto('/index.html');
    await importFixture(page);
    await card(page, 'Severance').click();
    const toggle = page.getByRole('switch', { name: /New-episode alerts/ });
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expect
      .poll(() => page.evaluate(() => window.__sent.filter((m) => m.method === 'episodeReminders').length))
      .toBeGreaterThan(0);
    // The show goes with the schedule, so the Android job can ask TMDB about new episodes.
    const last = await page.evaluate(() =>
      window.__sent.filter((m) => m.method === 'episodeReminders').at(-1)
    );
    expect(last.params.follow).toEqual([expect.objectContaining({ show: 'Severance', tmdbId: '95396' })]);
  });

  test('an episode ticked on the widget is applied when the app opens', async ({ page }) => {
    await page.goto('/index.html');
    await importFixture(page);
    const show = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('bookshelf');
          open.onsuccess = () => {
            const all = open.result.transaction('entries').objectStore('entries').getAll();
            all.onsuccess = () => resolve(all.result.find((e) => e.title === 'Severance'));
          };
        })
    );
    const unwatched = show.episodeGuide.episodes.find(
      (ep) => ep.s > 0 && ep.aired && ep.aired <= '2026-01-01' && !show.watchedEpisodes.includes(ep.id)
    );
    await page.evaluate(
      ([entry, episode]) => (window.__widgetWatched = [{ entry, episode }]),
      [show.id, unwatched.id]
    );
    // Coming back to the app reads the widget's marks.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByText('Marked an episode watched from the widget.')).toBeVisible();
  });
});
