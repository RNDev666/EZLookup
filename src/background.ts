import {
  api,
  loadIconCache,
  loadSites,
  getMenuIconsEnabled,
  onSettingsChanged,
  saveIconCache,
  seedDefaultSites,
  SUPPORTS_MENU_ICONS,
  type Site,
} from './storage.ts';
import { fetchFaviconDataUrl, originOf } from './favicon.ts';
import { buildSearchUrl, isValidTemplate } from './url.ts';

const ROOT_MENU_ID = 'ezlookup-root';
const SITE_MENU_PREFIX = 'ezlookup-site:';

type MenuProps = chrome.contextMenus.CreateProperties & { icons?: Record<number, string> };

/**
 * Creates a menu item, retrying without the icon if the browser rejects it. Menu icons
 * are Firefox-only and submenu-only, so this keeps a rejection from losing the entry.
 */
function createMenu(props: MenuProps) {
  api.contextMenus.create(props, () => {
    if (!api.runtime.lastError || !props.icons) return;
    const { icons: _icons, ...withoutIcon } = props;
    api.contextMenus.create(withoutIcon);
  });
}

/** Fills in favicons for origins we don't have yet. Silently skips ones we can't fetch. */
async function refreshIconCache(sites: Site[]): Promise<Record<string, string>> {
  const cache = await loadIconCache();
  const origins = new Set(sites.map((site) => originOf(site.url)).filter((o) => o !== null));

  const missing = [...origins].filter((origin) => !(origin in cache));
  const fetched = await Promise.all(missing.map(fetchFaviconDataUrl));
  missing.forEach((origin, index) => {
    const dataUrl = fetched[index];
    if (dataUrl) cache[origin] = dataUrl;
  });

  // Drop icons for origins that are no longer configured.
  const pruned = Object.fromEntries(Object.entries(cache).filter(([o]) => origins.has(o)));
  await saveIconCache(pruned);
  return pruned;
}

async function rebuildMenus(): Promise<void> {
  await api.contextMenus.removeAll();

  const sites = (await loadSites()).filter((site) => site.name && isValidTemplate(site.url));
  if (sites.length === 0) return;

  const showIcons = SUPPORTS_MENU_ICONS && (await getMenuIconsEnabled());
  const icons = showIcons ? await refreshIconCache(sites) : {};

  createMenu({ id: ROOT_MENU_ID, title: 'EZLookup', contexts: ['selection'] });

  for (const site of sites) {
    const dataUrl = icons[originOf(site.url) ?? ''];
    createMenu({
      id: SITE_MENU_PREFIX + site.id,
      parentId: ROOT_MENU_ID,
      title: site.name,
      contexts: ['selection'],
      ...(dataUrl ? { icons: { 16: dataUrl } } : {}),
    });
  }
}

async function openLookup(siteId: string, selection: string, sourceTab?: chrome.tabs.Tab) {
  const site = (await loadSites()).find((candidate: Site) => candidate.id === siteId);
  if (!site) return;

  await api.tabs.create({
    url: buildSearchUrl(site.url, selection),
    // Open immediately to the right of the tab the lookup came from.
    index: sourceTab?.index === undefined ? undefined : sourceTab.index + 1,
    openerTabId: sourceTab?.id,
  });
}

api.contextMenus.onClicked.addListener((info, tab) => {
  const id = String(info.menuItemId);
  if (!id.startsWith(SITE_MENU_PREFIX) || !info.selectionText) return;
  void openLookup(id.slice(SITE_MENU_PREFIX.length), info.selectionText, tab);
});

api.action.onClicked.addListener(() => api.runtime.openOptionsPage());

api.runtime.onInstalled.addListener(async () => {
  await seedDefaultSites();
  await rebuildMenus();
});

// Chrome tears the service worker down between events; rebuild on every start.
api.runtime.onStartup.addListener(() => void rebuildMenus());
api.permissions.onAdded.addListener(() => void rebuildMenus());
onSettingsChanged(() => void rebuildMenus());

void rebuildMenus();
