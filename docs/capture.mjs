// Run from the repository root after npm run build. All examples use reserved domains.
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';
const root = resolve('dist/LinkLens');
const out = resolve('docs/images');
await mkdir(out, { recursive: true });
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  deviceScaleFactor: 2,
  viewport: { width: 404, height: 820 },
  reducedMotion: 'reduce',
  args: ['--disable-extensions-except=' + root, '--load-extension=' + root],
});
const heroUrl = 'https://demo.example.org/';
const data = async (file) => (await readFile(file)).toString('base64');
const mark = await data('logo.svg');
const font = await data('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2');
const hero = `<!doctype html><html lang="en"><meta charset="utf-8"><title>LinkLens</title><style>
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900}
body{margin:0;color:#181e1a;background-color:#f6f6f0;background-image:radial-gradient(#393f331a .85px,transparent 1px);background-size:16px 16px;font-family:Inter,Arial,sans-serif}
article{margin:50px 0 0 54px}
header{display:flex;align-items:center;gap:11px;font-size:30px;font-weight:745;letter-spacing:-1.6px}
h1{font-size:44px;line-height:1.04;letter-spacing:-2.3px;font-weight:695;margin:29px 0 22px}
p{font-size:15px;line-height:1.6;letter-spacing:-.3px;font-weight:475;margin:0;color:#48534d}
h1 span{color:#bd4112}
aside{position:absolute;top:31px;right:35px;width:365px;height:254px;border-radius:20px;background:#ffe5cf;border:1px solid #ffc292}
aside:before{content:'';position:absolute;inset:0;border-radius:inherit;background-image:linear-gradient(to right,#ec965233 1px, transparent 1px),linear-gradient(to bottom,#ec965233 1px,transparent 1px);background-size:18px 18px}
a{position:absolute;top:33px;left:34px;font-size:17px;font-weight:620;color:#253f9c;text-underline-offset:3px}
kbd{font:600 14px Inter;padding:4px 9px;border-radius:6px;border:1px solid #bcbfb4;border-bottom-width:3px;background:#fff;color:#161b18}
.pointer{position:absolute;top:47px;left:179px;pointer-events:none;filter:drop-shadow(0 1px 1px #0004)}
</style>
<article><header><img width="42" src="data:image/svg+xml;base64,${mark}">LinkLens</header>
<h1>Check the link<br><span>before you click.</span></h1>
<p>Hold <kbd>Alt</kbd> and hover to see the domain.</p></article>
<aside><a href="https://news.example.net/read?utm_source=email">news.example.org</a>
<svg class="pointer" width="22" height="25" viewBox="0 0 23 25"><path d="M2 2l18 11-8.5 1L7 22z" fill="#141916" stroke="white" stroke-width="1.8" stroke-linejoin="round"/></svg></aside></html>`;
const blocked = [];
await context.route(/^https?:\/\//, (r) => {
  if (r.request().url() === heroUrl)
    return r.fulfill({ status: 200, contentType: 'text/html', body: hero });
  blocked.push(r.request().url());
  return r.abort();
});
context.setDefaultTimeout(7500);
try {
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const page = await context.newPage();
  const file = (name) => out + '/' + name + '.png';
  const press = (name) => page.getByRole('button', { name, exact: true }).click();
  const address = page.getByRole('textbox', { name: 'Web address' });
  const ready = async () => {
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
  };
  const shot = async (name, selector = '.shell') => {
    await ready();
    await page.locator(selector).screenshot({ path: file(name), animations: 'disabled', caret: 'hide' });
  };
  const submit = async (url) => {
    await address.fill(url);
    await press('Inspect link');
    await page.locator('.verdict').waitFor();
  };
  await page.goto(new URL('popup.html', worker.url()).href);
  await address.waitFor();
  await shot('inspector');
  await press('Compare link text');
  await page.getByLabel('Displayed link text').fill('news.example.org');
  await address.fill('https://news.example.net/read');
  await shot('compare');
  await address.press('Enter');
  await page.getByText('Domain mismatch', { exact: true }).waitFor();
  await shot('mismatch');
  await press('New check');
  await press('Try example');
  await shot('sample');
  await press('New check');
  await submit('https://news.example.net/read?article=12&utm_source=email&utm_campaign=weekly');
  await page.getByText('Preview filtered URL').click();
  await shot('filter');
  await press('New check');
  await submit(
    'https://go.example.org/?to=' + encodeURIComponent('https://example.net/article?utm_medium=qr'),
  );
  await shot('outer');
  await page.locator('.embedded button').click();
  await page.getByText('Tracking detected', { exact: true }).waitFor();
  await shot('inner');
  await press('New check');
  await submit('https://аpp.example.org/');
  await page.getByText('Mixed writing systems', { exact: true }).waitFor();
  await shot('scripts');
  await press('New check');
  await submit('https://example.org/article');
  await shot('clear');
  await press('New check');
  await press('Settings');
  await page.getByRole('switch', { name: 'Tracking parameters' }).click();
  await shot('settings');
  await press('Back');
  await submit('https://example.org/article?utm_source=qr');
  await shot('partial');
  await press('Settings');
  await press('Reset');
  await press('Back');
  await press('New check');
  await press('QR code');
  await shot('qr');
  const input = page.locator('input[type=file]');
  await input.setInputFiles('tests/fixtures/note.png');
  await page.getByRole('alert').waitFor();
  await shot('qr-text');
  await input.setInputFiles('tests/fixtures/link.png');
  await page.locator('.verdict').waitFor();
  await shot('qr-report');
  await page.setViewportSize({ width: 830, height: 320 });
  await page.goto(heroUrl);
  await ready();
  await page.locator('a').hover();
  await page.keyboard.down('Alt');
  await page.locator('[data-linklens-preview]').waitFor();
  await page.screenshot({ path: file('linklens') });
  await page.keyboard.up('Alt');
  await page.setViewportSize({ width: 620, height: 680 });
  await page.goto(pathToFileURL(resolve('dist/LinkLens.html')).href);
  await address.waitFor();
  await ready();
  await page.screenshot({ path: file('portable') });
  assert.deepEqual(blocked, []);
} finally {
  await context.close();
}
