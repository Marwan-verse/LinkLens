import assert from 'node:assert/strict';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const linkUrl = 'https://news.example.net/read?utm_source=email';
const label = 'news.example.org';

async function waitFor(read, description) {
  for (let i = 0; i < 80; i++) {
    const value = await read();
    if (value) return value;
    await delay(50);
  }
  assert.fail('Timed out waiting for ' + description);
}

// Only choosing the native context-menu item is simulated. The installed
// worker, message exchange and Chrome toolbar popup all run in Chromium.
async function checkMenu(session, worker, extensionId, tab, qaDir) {
  const popupUrl = `chrome-extension://${extensionId}/popup.html`;
  const popups = async () =>
    (await session.send('Target.getTargets')).targetInfos
      .filter((t) => t.url === popupUrl)
      .map((t) => t.targetId);
  const before = await popups();
  await worker.evaluate(
    ({ linkUrl, tab }) =>
      chrome.contextMenus.onClicked.dispatch({ menuItemId: 'inspect-link', frameId: 0, linkUrl }, tab),
    { linkUrl, tab },
  );
  const targetId = await waitFor(
    async () => (await popups()).find((id) => !before.includes(id)),
    'popup',
  );
  // Toolbar popups are not part of Playwright's context.pages().
  const { sessionId } = await session.send('Target.attachToTarget', { targetId });
  let id = 0;
  async function send(method) {
    const reply = once(session, 'Target.receivedMessageFromTarget', {
      signal: AbortSignal.timeout(4000),
    });
    const message = JSON.stringify({ id: ++id, method });
    await session.send('Target.sendMessageToTarget', { sessionId, message });
    const [event] = await reply;
    const data = JSON.parse(event.message);
    assert.equal(data.id, id);
    return data.result;
  }
  const text = await waitFor(async () => {
    const { nodes } = await send('Accessibility.getFullAXTree');
    const text = nodes.map((n) => n.name?.value).join(' ');
    return text.includes('Page link') && text;
  }, 'selected link');
  assert.match(text, /Domain mismatch/);
  assert.ok(text.includes(label) && text.includes(linkUrl));
  const image = await send('Page.captureScreenshot');
  await writeFile(join(qaDir, 'page-link.png'), Buffer.from(image.data, 'base64'));
}

export async function exerciseLinks(context, worker, extensionId, qaDir) {
  const page = await context.newPage();
  const settings = await worker.evaluate(() => chrome.storage.local.get('settings'));
  const enable = (hover) =>
    worker.evaluate((hover) => chrome.storage.local.set({ settings: { hover } }), hover);
  const server = createServer((_, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/html',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    });
    res.end(`<!doctype html><style>body{margin:40px;font:16px Segoe UI;background:#f2f3f5}</style>
      Read the newsletter at <a href="${linkUrl}"><strong>${label}</strong></a>.`);
  });
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    await enable(true);
    await page.setViewportSize({ width: 420, height: 320 });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.bringToFront();
    page.setDefaultTimeout(4000);
    const anchor = page.locator('a');
    const tip = page.locator('[data-linklens-preview]');
    await anchor.hover();
    assert.equal(await tip.count(), 0);
    await page.keyboard.down('Alt');
    await tip.waitFor();
    const session = await context.newCDPSession(page);
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const text = nodes.map((n) => n.name?.value).join(' ');
    assert.match(text, /example\.net/);
    assert.match(text, /Domain mismatch/);
    assert.equal(await tip.evaluate((el) => getComputedStyle(el).pointerEvents), 'none');
    await page.screenshot({ path: join(qaDir, 'hover.png') });
    await page.keyboard.up('Alt');
    await tip.waitFor({ state: 'detached' });

    await page.mouse.move(10, 10);
    await page.keyboard.down('Alt');
    await anchor.hover();
    await tip.waitFor();
    await page.mouse.move(10, 10);
    await tip.waitFor({ state: 'detached' });
    await page.keyboard.up('Alt');
    await page.keyboard.press('Tab');
    assert.ok(await anchor.evaluate((el) => el === document.activeElement));
    await page.keyboard.down('Alt');
    await tip.waitFor();
    await page.keyboard.press('Escape');
    await tip.waitFor({ state: 'detached' });
    await page.keyboard.up('Alt');
    await enable(false);
    await page.keyboard.down('Alt');
    await anchor.hover();
    await page.waitForTimeout(300);
    assert.equal(await tip.count(), 0);
    await page.keyboard.up('Alt');
    await enable(true);

    const tab = await worker.evaluate(async () => {
      const [{ id, windowId }] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return { id, windowId };
    });
    const readLabel = () =>
      worker.evaluate(
        ({ id, url }) => chrome.tabs.sendMessage(id, { type: 'label', url }, { frameId: 0 }),
        { id: tab.id, url: linkUrl },
      );
    await anchor.click({ button: 'right' });
    assert.equal((await readLabel()).label, label);
    assert.equal((await readLabel()).label, '');
    await anchor.click({ button: 'right' });
    await checkMenu(session, worker, extensionId, tab, qaDir);
    await session.detach();
  } finally {
    server.close();
    await page.close();
    await worker.evaluate(
      (saved) =>
        'settings' in saved ? chrome.storage.local.set(saved) : chrome.storage.local.remove('settings'),
      settings,
    );
  }
}
