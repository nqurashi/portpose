import { expect, test, type Page, type Request } from '@playwright/test';
import path from 'node:path';
import { COUNTER_PATH, trackExternalRequests, unlockDownload, useVision } from './helpers';

const FIX = path.resolve(__dirname, '../tests/fixtures');

function counterPosts(page: Page) {
  const posts: Request[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname === COUNTER_PATH) posts.push(r);
  });
  return posts;
}

async function download(page: Page) {
  await unlockDownload(page);
  const dl = page.getByTestId('download');
  await Promise.all([page.waitForEvent('download'), dl.click()]);
}

test.beforeEach(({ page }) => useVision(page));

test.describe('photos processed counter', () => {
  test('hero shows the starting figure plus the live server count', async ({ page }) => {
    await page.route(`**${COUNTER_PATH}`, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"count": 1234}' }),
    );
    await page.goto('/');
    const box = page.getByTestId('photos-processed');
    await expect(box).toContainText('Free Photos Processed:');
    await expect(page.getByTestId('photos-processed-count')).toHaveText('5,631');
  });

  test('hero keeps the starting figure when the counter is unavailable or returns junk', async ({ page }) => {
    await page.route(`**${COUNTER_PATH}`, (route) => route.fulfill({ status: 503, body: 'down' }));
    await page.goto('/');
    await expect(page.getByTestId('photos-processed-count')).toHaveText('4,397');
    await page.unroute(`**${COUNTER_PATH}`);
    await page.route(`**${COUNTER_PATH}`, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"count": -50}' }),
    );
    await page.reload();
    await expect(page.getByTestId('photos-processed-count')).toHaveText('4,397');
  });

  test('a download adds one per photo with an empty request, and the hero shows it', async ({
    page,
    baseURL,
  }) => {
    const external = trackExternalRequests(page, baseURL!, ['portrait-1200x1600', 'portrait-800']);
    const posts = counterPosts(page);
    await page.goto('/create/?format=us-visa');
    await page.getByTestId('file-input').setInputFiles(path.join(FIX, 'portrait-1200x1600.jpg'));
    await page.getByTestId('to-review').click();
    await download(page);
    await expect.poll(() => posts.length).toBe(1);
    // Same photo again: not counted twice.
    await download(page);
    await page.waitForTimeout(300);
    expect(posts.length).toBe(1);
    const res = await posts[0]!.response();
    expect(res?.status()).toBe(200);
    const { count } = (await res!.json()) as { count: number };
    expect(posts[0]!.postData() ?? '').toBe('');
    expect(posts[0]!.headers()['x-portpose-event']).toBe('download');
    expect(new URL(posts[0]!.url()).search).toBe('');

    // Another photo counts again.
    await page.getByRole('button', { name: 'Choose another photo' }).click();
    await page.getByRole('button', { name: 'Yes, choose another photo' }).click();
    await page.getByTestId('file-input').setInputFiles(path.join(FIX, 'portrait-800.png'));
    await page.getByTestId('to-review').click();
    await download(page);
    await expect.poll(() => posts.length).toBe(2);

    await page.goto('/');
    await expect
      .poll(async () =>
        Number((await page.getByTestId('photos-processed-count').innerText()).replace(/,/g, '')),
      )
      .toBeGreaterThanOrEqual(4397 + count + 1);
    expect(external).toEqual([]);
  });

  test('the download still works when the counter is down', async ({ page }) => {
    await page.route(`**${COUNTER_PATH}`, (route) => route.abort());
    await page.goto('/create/?format=us-visa');
    await page.getByTestId('file-input').setInputFiles(path.join(FIX, 'portrait-1200x1600.jpg'));
    await page.getByTestId('to-review').click();
    await download(page);
    await expect(page.getByTestId('download')).toBeVisible();
  });
});
