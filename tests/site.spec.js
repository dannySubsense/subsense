import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('entrance, every project, and public package', async ({ page, request }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto('./');
  await expect(page.locator('.project-strip a')).toHaveCount(1);
  await expect(page.locator('.sheets')).toHaveAttribute('poster', 'assets/sheet-1-poster.jpg');
  await expect(page.locator('.sheets')).toHaveJSProperty('muted', true);
  await page.getByRole('button', { name: 'Texture audio', exact: true }).click();
  await expect(page.locator('.sheets')).toHaveJSProperty('muted', false);
  await page.getByRole('button', { name: 'Texture audio', exact: true }).click();
  await expect(page.locator('.sheets')).toHaveJSProperty('muted', true);
  await expect.poll(() => page.locator('.sheets').evaluate(video => video.readyState)).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: testInfo.outputPath('index.png') });
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', testInfo.project.use.viewport.width);
  await expect(page.locator('.project-strip a')).toHaveAttribute('href', 'becoming-agential/');
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Archive' }).click();
  await expect(page.locator('.archive-card')).toHaveCount(1);
  await expect(page.locator('.archive-card')).toHaveAttribute('href', 'becoming-agential/');
  expect(errors).toEqual([]);
  for (const path of ['CONTENT-WORKFLOW.md', 'docs/00-PROJECT-CONTEXT.md', 'subsense-original-content/', '.git/config', 'package.json']) {
    expect((await request.get(path)).status()).toBe(404);
  }
  const version = await (await request.get('version.json')).json();
  expect(version.revision).toMatch(/^[0-9a-f]{40}$/);
});

test('placeholder entries show the rebuild note; the old Becoming Agential entry opens the page', async ({ page }, testInfo) => {
  for (const route of ['#entry/sonic-salad', '#entry/no-such-entry', '#about', '#archive']) {
    await page.goto(`./${route}`);
    await expect(page.locator('.rebuild-note')).toHaveText('Subsense is being rebuilt.');
    await expect(page.locator('.archive-card')).toHaveCount(1);
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', testInfo.project.use.viewport.width);
  }
  await page.screenshot({ path: testInfo.outputPath('rebuild.png'), fullPage: true });
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Index' }).click();
  await expect(page.locator('.threshold')).toBeVisible();
  await page.goto('./#entry/becoming-agential');
  await expect(page).toHaveURL(/\/becoming-agential\/$/);
  await expect(page).toHaveTitle('Becoming Agential — Reorienting Agency');
});

test('reduced motion and keyboard entrance', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.locator('.sheets')).toHaveJSProperty('paused', true);
  await expect(page.locator('.project-strip')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.threshold')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await page.getByRole('link', { name: 'Becoming Agential', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle('Becoming Agential — Reorienting Agency');
});

test('Becoming Agential test page loads its three compositions without third-party media', async ({ page, request }, testInfo) => {
  const errors = [];
  const requested = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', item => requested.push(item.url()));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto('./studies/becoming-agential/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
  await expect(page.getByRole('heading', { name: 'Becoming Agential', level: 1 })).toBeVisible();
  for (const study of ['cabinet', 'plate', 'field']) {
    await page.locator(`[data-study="${study}"]`).click();
    await expect(page.locator(`#${study}`)).toBeVisible();
    await page.waitForTimeout(800);
    await page.screenshot({ path: testInfo.outputPath(`study-${study}.png`), fullPage: true });
  }
  await page.locator('[data-study="cabinet"]').click();
  await page.locator('.cabinet-margin .notation-element').click();
  await expect(page.locator('#notation-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
  expect(requested.filter(url => /guqin-elements|precedents|itay|10ft6|collection\.html/.test(url))).toEqual([]);
  for (const path of ['studies/becoming-agential/collection.html', 'studies/becoming-agential/provenance.json', 'studies/becoming-agential/assets/guqin-elements/yin.png'])
    expect((await request.get(path)).status()).toBe(404);
});

test('Becoming Agential field turns the landscape as a tracked point cloud', async ({ page }, testInfo) => {
  // Hundreds of thousands of points render slowly in CI's software GL.
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto('./studies/becoming-agential/field.html');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
  await expect(page.getByRole('heading', { name: 'Becoming Agential', level: 1 })).toBeVisible();
  await expect(page.locator('.rail .thumb')).toHaveCount(11);
  await expect(page.locator('.chapter')).toHaveCount(12);
  await page.locator('.rail .thumb').nth(2).click();
  await expect(page.locator('.chapter').nth(3)).toHaveClass(/\bin\b/);
  await expect(page.locator('.chapter').nth(3).locator('.block').first()).toBeVisible();
  await expect.poll(() => page.locator('.signal-feed').textContent()).toContain('1,0,');
  const plate = page.locator('#stage');
  if (await page.locator('.stage.live').count()) {
    await expect(page.locator('#readout-points')).toContainText(/PTS \d/);
    const first = Number(await plate.getAttribute('data-frame'));
    await expect.poll(async () => Number(await plate.getAttribute('data-frame'))).toBeGreaterThan(first);
    await page.getByRole('button', { name: 'Pause motion' }).click();
    const held = await plate.getAttribute('data-frame');
    await page.waitForTimeout(400);
    expect(await plate.getAttribute('data-frame')).toBe(held);
  } else {
    await expect(page.locator('.stage-fallback')).toBeVisible();
  }
  await page.screenshot({ path: testInfo.outputPath('field.png'), fullPage: true });
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', testInfo.project.use.viewport.width);
  expect(errors).toEqual([]);
});

test('subsense.art/becoming-agential/ serves the Becoming Agential page with all its files', async ({ page }) => {
  const failed = [];
  page.on('response', r => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
  await page.goto('./becoming-agential/');
  await expect(page).toHaveTitle('Becoming Agential — Reorienting Agency');
  await expect(page.locator('.thumb')).toHaveCount(11);
  await expect(page.locator('.chapter')).toHaveCount(12);
  expect(failed).toEqual([]);
});
