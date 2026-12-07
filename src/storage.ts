/** Firefox exposes `browser`, Chrome exposes `chrome`; both are promise-based under MV3. */
export const api: typeof chrome =
  (globalThis as { browser?: typeof chrome }).browser ?? globalThis.chrome;

export interface Site {
  id: string;
  name: string;
  /** Search URL where `%s` is replaced by the selected text. */
  url: string;
  autoName?: boolean;
  iconIndex?: number;
}

const SITES_KEY = 'sites';
const SITES_MIGRATED_KEY = 'sitesMigratedToLocal';
const MENU_ICONS_KEY = 'menuIcons';
const ICON_CACHE_KEY = 'iconCache';

/** Firefox alone supports per-item context-menu icons. */
export const SUPPORTS_MENU_ICONS = 'browser' in globalThis;

export const DEFAULT_SITES: readonly Omit<Site, 'id'>[] = [];

export function newSite(fields: Partial<Site> = {}): Site {
  return { id: crypto.randomUUID(), name: '', url: '', autoName: true, iconIndex: 0, ...fields };
}

let migrationPromise: Promise<void> | undefined;
async function migrateSitesToLocal(): Promise<void> {
  migrationPromise ??= (async () => {
    const local = await api.storage.local.get([SITES_KEY, SITES_MIGRATED_KEY]);
    if (local[SITES_MIGRATED_KEY]) return;
    if (local[SITES_KEY] === undefined) {
      const synced = await api.storage.sync.get(SITES_KEY);
      if (synced[SITES_KEY] !== undefined) {
        await api.storage.local.set({ [SITES_KEY]: synced[SITES_KEY] });
      }
    }
    await api.storage.local.set({ [SITES_MIGRATED_KEY]: true });
    await api.storage.sync.remove(SITES_KEY);
  })();
  return migrationPromise;
}

export async function loadSites(): Promise<Site[]> {
  await migrateSitesToLocal();
  const sites = (await api.storage.local.get(SITES_KEY))[SITES_KEY];
  return Array.isArray(sites) ? (sites as Site[]) : [];
}

export async function saveSites(sites: Site[]): Promise<void> {
  await api.storage.local.set({ [SITES_KEY]: sites });
}

/** Creates the initial empty site list and migrates existing EZerLookup settings once. */
export async function seedDefaultSites(): Promise<void> {
  await migrateSitesToLocal();
  const stored = await api.storage.local.get(SITES_KEY);
  if (stored[SITES_KEY] === undefined) await saveSites(DEFAULT_SITES.map(newSite));
}

export async function getMenuIconsEnabled(): Promise<boolean> {
  return (await api.storage.sync.get(MENU_ICONS_KEY))[MENU_ICONS_KEY] === true;
}

export async function setMenuIconsEnabled(enabled: boolean): Promise<void> {
  await api.storage.sync.set({ [MENU_ICONS_KEY]: enabled });
}

/** Icon candidates are data URLs keyed by origin; this cache stays local and is not synced. */
export async function loadIconCache(): Promise<Record<string, string[]>> {
  return (await api.storage.local.get(ICON_CACHE_KEY))[ICON_CACHE_KEY] ?? {};
}

export async function saveIconCache(cache: Record<string, string[]>): Promise<void> {
  await api.storage.local.set({ [ICON_CACHE_KEY]: cache });
}

export function onSettingsChanged(listener: () => void): void {
  api.storage.onChanged.addListener((changes, area) => {
    if (
      (area === 'local' && SITES_KEY in changes) ||
      (area === 'sync' && MENU_ICONS_KEY in changes)
    ) listener();
  });
}

export function onIconCacheChanged(listener: () => void): void {
  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && ICON_CACHE_KEY in changes) listener();
  });
}
