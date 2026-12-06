// The library's media tabs (icons, the chosen one with its word), the count
// under them, and the tabs pinned under the status bar as the shelf scrolls.
import { test, expect } from './app-test.js';

async function importFixture(page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('input[type=file][accept*="json"]').setInputFiles('e2e/fixtures/shelf.json');
  // The backup is shown beside the shelf first (style.md §8.27).
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(page.getByText('Imported 7 entries')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html');
  await importFixture(page);
});

test('the tabs are icons, the chosen one shows its word, and the count sits under them', async ({ page }) => {
  const tabs = page.locator('.lib-tabs');
  const words = tabs.locator('.icon-tab-word');
  await expect(tabs.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
  // No counts on the tabs: one count, for what the tab shows, under them.
  await expect(tabs.locator('.badge')).toHaveCount(0);
  await expect(page.locator('.lib-count')).toHaveText('7 entries');

  await tabs.getByRole('tab', { name: 'Books' }).click();
  await expect(page.locator('.lib-count')).toHaveText('4 books');
  // Only the chosen tab's word is shown; the others keep it for screen readers.
  await expect(words.nth(1)).toHaveCSS('opacity', '1');
  await expect(words.nth(0)).toHaveCSS('opacity', '0');
  await expect(tabs.getByRole('tab', { name: 'All' })).toHaveAccessibleName('All');

  await page.getByRole('searchbox', { name: 'Filter library' }).fill('hob');
  await expect(page.locator('.lib-count')).toHaveText('1 of 4 books');

  await tabs.getByRole('tab', { name: 'TV' }).click();
  await page.getByRole('searchbox', { name: 'Filter library' }).fill('');
  await expect(page.locator('.lib-count')).toHaveText('1 TV show');
});

test('the tabs stay pinned at the top as the shelf scrolls, on a strip once they stick', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 700 });
  const bar = page.locator('.lib-tabs');
  await expect(bar).not.toHaveClass(/is-stuck/);
  // One set of tabs, never a copy.
  await expect(page.getByRole('tablist', { name: 'Show' })).toHaveCount(1);

  await page.mouse.move(200, 400);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 150);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(900);
  await expect(bar).toHaveClass(/is-stuck/);
  await expect(bar).toBeInViewport();
  expect((await bar.boundingBox()).y).toBeLessThan(4);

  // Choosing a tab while pinned shows that shelf from its start.
  await bar.getByRole('tab', { name: 'Books' }).click();
  await expect(bar.getByRole('tab', { name: 'Books' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.lib-count')).toHaveText('4 books');
  await expect(page.locator('.lib-count')).toBeInViewport();
});
