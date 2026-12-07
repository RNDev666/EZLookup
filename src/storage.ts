/** Firefox exposes `browser`, Chrome exposes `chrome`; both are promise-based under MV3. */
export const api: typeof chrome =
  (globalThis as { browser?: typeof chrome }).browser ?? globalThis.chrome;

export interface Site {
  id: string;
  name: string;
  /** Search URL where `%s` is replaced by the selected text. */
  url: string;
}

const SITES_KEY = 'sites';
const MENU_ICONS_KEY = 'menuIcons';
const ICON_CACHE_KEY = 'iconCache';

/** Only Firefox lets `menus.create` carry a per-item icon; Chrome menu items are text-only. */
export const SUPPORTS_MENU_ICONS = 'browser' in globalThis;

export const DEFAULT_SITES: readonly Omit<Site, 'id'>[] = [
  { name: 'Google', url: 'https://www.google.com/search?q=%s' },
  { name: 'YouTube', url: 'https://www.youtube.com/results?search_query=%s' },
  { name: 'IMDb', url: 'https://www.imdb.com/find/?q=%s' },
  { name: 'Wikipedia', url: 'https://en.wikipedia.org/w/index.php?search=%s' },
];

export function newSite(fields: Partial<Site> = {}): Site {
  return { id: crypto.randomUUID(), name: '', url: '', ...fields };
}

export async function loadSites(): Promise<Site[]> {
  const stored = await api.storage.sync.get(SITES_KEY);
  const sites = stored[SITES_KEY];
  return Array.isArray(sites) ? (sites as Site[]) : [];
}

export async function saveSites(sites: Site[]): Promise<void> {
  await api.storage.sync.set({ [SITES_KEY]: sites });
}

/** Seeds the default sites the first time the extension runs. */
export async function seedDefaultSites(): Promise<void> {
  const stored = await api.storage.sync.get(SITES_KEY);
  if (stored[SITES_KEY] === undefined) {
    await saveSites(DEFAULT_SITES.map(newSite));
  }
}

/** Whether favicons should be shown next to the Firefox context-menu entries. */
export async function getMenuIconsEnabled(): Promise<boolean> {
  return (await api.storage.sync.get(MENU_ICONS_KEY))[MENU_ICONS_KEY] === true;
}

export async function setMenuIconsEnabled(enabled: boolean): Promise<void> {
  await api.storage.sync.set({ [MENU_ICONS_KEY]: enabled });
}

/** Favicon data URLs keyed by origin. Local, not synced - it is a rebuildable cache. */
export async function loadIconCache(): Promise<Record<string, string>> {
  return (await api.storage.local.get(ICON_CACHE_KEY))[ICON_CACHE_KEY] ?? {};
}

export async function saveIconCache(cache: Record<string, string>): Promise<void> {
  await api.storage.local.set({ [ICON_CACHE_KEY]: cache });
}

export function onSettingsChanged(listener: () => void): void {
  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && (SITES_KEY in changes || MENU_ICONS_KEY in changes)) listener();
  });
}

export function onIconCacheChanged(listener: () => void): void {
  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && ICON_CACHE_KEY in changes) listener();
  });
}
