import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { unzipSync } from 'fflate';

const require = createRequire(import.meta.url);
const qa = path.resolve('test-results');
await mkdir(qa, { recursive: true });
const dist = path.resolve('dist/LinkLens');
const archive = unzipSync(await readFile('dist/LinkLens-Chrome.zip'));
const manifest = JSON.parse(Buffer.from(archive['manifest.json']).toString());
assert.equal(manifest.manifest_version, 3);
for (const name of [
  manifest.action.default_popup,
  manifest.background.service_worker,
  ...manifest.content_scripts[0].js,
  ...Object.values(manifest.icons),
  'popup.css',
  'popup.js',
  'THIRD-PARTY-NOTICES.txt',
]) {
  assert.deepEqual(Buffer.from(archive[name]), await readFile(path.join(dist, name)));
}
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 404, height: 580 },
  reducedMotion: 'reduce',
  args: ['--disable-extensions-except=' + dist, '--load-extension=' + dist],
});
const errors = [],
  external = [],
  audits = {},
  metrics = {};
context.setDefaultTimeout(5000);
context.on('page', (p) => {
  p.on('pageerror', (e) => errors.push('error ' + e.message));
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 250));
  });
});
await context.route(/^https?:\/\//, (route) => {
  const url = new URL(route.request().url());
  if (url.hostname === '127.0.0.1') return route.continue();
  external.push(url.origin);
  return route.abort();
});
const page = await context.newPage();
await page.addInitScript(() => {
  // Keep the host clipboard untouched during reproducible tests.
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: async (text) => {
        window.copiedText = text;
      },
    },
    configurable: true,
  });
  const timing = (window.renderTiming = { lcp: null, cls: 0 });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) timing.cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((list) => {
    timing.lcp = list.getEntries().at(-1)?.startTime;
  }).observe({ type: 'largest-contentful-paint', buffered: true });
});
const btn = (name) => page.getByRole('button', { name, exact: true });
const press = async (name) => btn(name).click();
const text = (value) => page.getByText(value, { exact: true }).first().waitFor();
const address = page.getByRole('textbox', { name: 'Web address' });
const shot = async (name) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(qa, name + '.png'), fullPage: true });
  const widths = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    innerWidth,
    document.querySelector('.shell').scrollWidth,
    document.querySelector('.shell').clientWidth,
  ]);
  assert.ok(widths[0] <= widths[1] && widths[2] <= widths[3], 'Overflow ' + name + ' ' + widths);
};
const axePath = require.resolve('axe-core/axe.min.js');
const axe = await readFile(axePath, 'utf8');
async function audit(name) {
  // Execute test instrumentation in the isolated Playwright test profile.
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(axe);
  const violations = await page.evaluate(async () =>
    (
      await window.axe.run({
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
        },
      })
    ).violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
  );
  audits[name] = violations;
  console.log('axe', name, JSON.stringify(violations));
}
async function inspect(url) {
  await address.fill(url);
  await address.press('Enter');
}
async function getTiming(name) {
  metrics[name] = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      load: nav?.loadEventEnd,
      firstPaint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      ...window.renderTiming,
    };
  });
}
async function load(url) {
  await page.goto(url);
  await address.waitFor();
  await page.evaluate(() => document.fonts.ready);
}

try {
  const serviceWorker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const id = new URL(serviceWorker.url()).hostname;
  const popup = 'chrome-extension://' + id + '/popup.html';
  await load(popup);
  assert.equal(
    await page.evaluate(() => document.activeElement.getAttribute('aria-label')),
    'Web address',
  );
  await shot('popup');
  await audit('popup');
  await getTiming('popup');
  await address.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Compare link text');
  await shot('keyboard');
  await page.keyboard.press('Enter');
  await page.getByLabel('Displayed link text').fill('www.example.org');
  await inspect('https://news.example.net/notes?id=1&utm_source=test');
  await text('Domain mismatch');
  await text('example.net');
  await shot('comparison');
  await audit('comparison');
  await page.getByText('Preview filtered URL').click();
  await text('https://news.example.net/notes?id=1');
  await press('Copy filtered URL');
  await text('Copied');
  assert.equal(await page.evaluate(() => window.copiedText), 'https://news.example.net/notes?id=1');
  await press('New check');
  await press('Try example');
  await text('Domain mismatch');
  await shot('example');
  await press('New check');
  await inspect('data:text/plain,XYZ');
  await page.getByRole('alert').waitFor();
  await shot('invalid');
  await audit('invalid');
  await press('Clear link');
  await inspect('example.org');
  await text('No flags found');
  await shot('clear');
  await audit('clear');
  await press('Copy URL');
  await text('Copied');
  assert.equal(await page.evaluate(() => window.copiedText), 'https://example.org/');
  await press('New check');
  await press('Compare link text');
  await page.getByLabel('Displayed link text').fill('Read more');
  await inspect('https://example.org');
  await text('No domain was available in the link text to compare.');
  await press('New check');
  await inspect(
    'https://wrapper.example.org/go?url=' +
      encodeURIComponent(encodeURIComponent('https://example.net/article?utm_medium=qr')),
  );
  await text('Embedded link');
  await shot('embedded');
  await page.locator('.embedded button').click();
  await text('example.net');
  await text('Tracking parameters');
  await press('Back');
  await text('example.org');
  await press('New check');
  await press('Settings');
  await page.getByRole('switch', { name: 'Tracking parameters' }).click();
  await shot('settings');
  await audit('settings');
  await page.reload();
  await inspect('https://example.org/?utm_medium=qr');
  await text('Some checks are off');
  await text('Limited check');
  await shot('partial');
  await press('Some checks are off');
  await press('Reset');
  await press('Back');
  await text('Tracking parameters');
  await press('New check');
  await press('QR code');
  await shot('qr');
  await audit('qr');
  const setFile = (name) =>
    page.locator('input[type=file]').setInputFiles('tests/fixtures/' + name + '.png');
  await setFile('blank');
  await text('Reading QR code…');
  await shot('loading');
  await text('No QR code found. Try a closer crop with a clear border.');
  await setFile('note');
  await text('This QR code doesn’t contain a usable HTTP or HTTPS link. Try another image.');
  await shot('not-a-link');
  await setFile('screenshot');
  await text('example.org');
  await text('Tracking parameters');
  await shot('qr-success');
  await press('New check');
  await press('Link');
  const pasteImage = async (action) =>
    page.evaluate(
      ({ data, action }) => {
        const f = new File([Uint8Array.from(atob(data), (x) => x.charCodeAt(0))], 'local.png', {
          type: 'image/png',
        });
        const dt = new DataTransfer();
        dt.items.add(f);
        if (action === 'paste')
          window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
        else
          document
            .querySelector('.shell')
            .dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true }));
      },
      { action, data: (await readFile('tests/fixtures/link.png')).toString('base64') },
    );
  for (const action of ['paste', 'drop']) {
    await pasteImage(action);
    await text('example.org');
    await press('New check');
  }
  assert.deepEqual(await page.evaluate(async () => Object.keys(await chrome.storage.local.get(null))), [
    'settings',
  ]);
  assert.deepEqual(await page.evaluate(() => chrome.storage.session.get(null)), {});
  console.log('Extension popup, settings, copy, links and QR passed.');
  const standalone = pathToFileURL(path.resolve('dist/LinkLens.html')).href;
  await page.setViewportSize({ width: 1440, height: 900 });
  await load(standalone);
  await shot('desktop');
  await getTiming('file');
  await audit('file');
  await press('Try example');
  await text('Domain mismatch');
  await shot('desktop-report');
  await press('New check');
  await page.setViewportSize({ width: 768, height: 900 });
  await press('QR code');
  await shot('tablet');
  await setFile('link');
  await text('example.org');
  await press('New check');
  await press('Link');
  await page.setViewportSize({ width: 375, height: 812 });
  await shot('narrow');
  await inspect(
    'https://' +
      ('verylong'.repeat(7) + '.').repeat(3) +
      'example.org/' +
      's'.repeat(2400) +
      '?utm_source=abc',
  );
  await text('example.org');
  await shot('long');
  await audit('narrow-report');
  await press('New check');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await inspect('https://example.org/faq');
  await press('Copy URL');
  await page.getByLabel('Address to copy').waitFor();
  await shot('blocked-copy');
  assert.equal(await page.getByLabel('Address to copy').inputValue(), 'https://example.org/faq');
  await press('New check');
  await inspect('https://аpple.example.org');
  await text('Mixed writing systems');
  await shot('unicode');
  await page.setViewportSize({ width: 320, height: 680 });
  await press('New check');
  await shot('small');
  console.log('Portable file, different viewports, long inputs and manual copy fallback passed.');
  const { exerciseLinks } = await import('./interaction.mjs');
  await exerciseLinks(context, serviceWorker, id, qa);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.values(audits).flat(), []);
  console.log('All browser checks passed. No external requests or browser page errors.');
} finally {
  if (errors.length || external.length) console.log({ errors, external });
  await writeFile(
    path.join(qa, 'browser-checks.json'),
    JSON.stringify({ errors, external, audits, metrics }, null, 2),
  );
  await context.close();
}
