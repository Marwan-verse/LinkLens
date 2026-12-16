import { defaultRules, type Rules } from './inspect';

export type Settings = Rules & { hover: boolean };
export const defaults: Settings = { ...defaultRules, hover: true };
export const inExtension = typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id);

export async function readSettings(): Promise<Settings> {
  const saved = inExtension
    ? (await chrome.storage.local.get('settings')).settings
    : JSON.parse(localStorage.getItem('linklens-settings') ?? 'null');
  const settings = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof Settings)[]) {
    if (typeof saved?.[key] === 'boolean') settings[key] = saved[key];
  }
  return settings;
}

export async function writeSettings(settings: Settings) {
  if (inExtension) await chrome.storage.local.set({ settings });
  else localStorage.setItem('linklens-settings', JSON.stringify(settings));
}

export type MenuSelection = { url: string; label: string };
