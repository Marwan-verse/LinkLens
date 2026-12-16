import { inspectLink, defaultRules, type Rules } from './inspect';
import { readSettings, type MenuSelection } from './settings';

const menuId = 'inspect-link';
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: menuId, title: 'Inspect with LinkLens', contexts: ['link'] });
  });
});

// Inspection targets never go to storage or into an extension-page query string.
// The popup takes its window's selection once, within 15 seconds of the click.
const pending = new Map<number, MenuSelection>();
const popupUrl = chrome.runtime.getURL('popup.html');

async function inspectSelection(info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab) {
  if (info.menuItemId !== menuId || !info.linkUrl || tab?.id === undefined) return;
  const url = info.linkUrl.slice(0, 16_385);
  const windowId = tab.windowId;
  let label = '';
  try {
    const reply = await chrome.tabs.sendMessage(
      tab.id,
      { type: 'label', url },
      { frameId: info.frameId ?? 0 },
    );
    if (typeof reply?.label === 'string') label = reply.label.slice(0, 2048);
  } catch {
    // Pre-install tabs and browser-restricted pages have no content script.
  }
  const current = { url, label };
  pending.set(windowId, current);
  setTimeout(() => {
    if (pending.get(windowId) === current) pending.delete(windowId);
  }, 15_000);
  try {
    await chrome.action.openPopup({ windowId });
  } catch {
    // Retain a working inspector if the toolbar cannot open a popup.
    await chrome.tabs.create({ windowId, url: popupUrl }).catch(() => pending.delete(windowId));
  }
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
  void inspectSelection(info, tab);
});

async function preview(url: string, label: string) {
  const settings = await readSettings();
  if (!settings.hover) return { disabled: true };
  const { domain, hostname, findings } = inspectLink(url, label, settings);
  const partial = Object.keys(defaultRules).some((key) => !settings[key as keyof Rules]);
  const level = findings.some((f) => f.severity === 'warning')
    ? 'warning'
    : findings.length || partial
      ? 'notice'
      : 'clear';
  const titles = findings.slice(0, 3).map((f) => f.title);
  if (partial) titles.push('Some checks are off');
  return { domain, hostname, level, titles };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message?.type === 'takeSelection' && sender.url === popupUrl) {
    const id = message.windowId;
    const selection = pending.get(id);
    pending.delete(id);
    respond(selection ?? null);
    return;
  }
  if (message?.type === 'preview' && sender.tab && typeof message.url === 'string') {
    const label = typeof message.label === 'string' ? message.label.slice(0, 2048) : '';
    preview(message.url, label).then(respond, (err: unknown) => {
      respond({ error: err instanceof Error ? err.message : 'Preview unavailable' });
    });
    return true;
  }
});
