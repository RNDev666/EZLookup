import {
  api,
  loadIconCache,
  loadSites,
  getMenuIconsEnabled,
  onSettingsChanged,
  onIconCacheChanged,
  saveIconCache,
  seedDefaultSites,
  SUPPORTS_MENU_ICONS,
  type Site,
} from './storage.ts';
import { fetchFaviconCandidates, originOf } from './favicon.ts';
import { buildSearchUrl, isValidTemplate } from './url.ts';

const ROOT_MENU_ID = 'ezerlookup-root';
const SITE_MENU_PREFIX = 'ezerlookup-site:';
const iconFetches = new Map<string, Promise<{ count: number; missingOrigins: string[] }>>();

type MenuProps = chrome.contextMenus.CreateProperties & { icons?: Record<number, string> };

function createMenu(props: MenuProps) {
  api.contextMenus.create(props, () => {
    if (!api.runtime.lastError || !props.icons) return;
    const { icons: _icons, ...withoutIcon } = props;
    api.contextMenus.create(withoutIcon);
  });
}

function fetchAndSaveIconCandidates(origin: string, force = false) {
  try {
    const parsed = new URL(origin);
    if (!/^https?:$/.test(parsed.protocol) || parsed.origin !== origin) {
      return Promise.resolve({ count: 0, missingOrigins: [] });
    }
    const existing = iconFetches.get(origin);
    if (existing) return existing;

    const task = (async () => {
      const cache = await loadIconCache();
      if (!force && Object.hasOwn(cache, origin)) {
        return { count: cache[origin]?.length ?? 0, missingOrigins: [] };
      }
      const result = await fetchFaviconCandidates(origin, force);
      cache[origin] = result.icons;
      await saveIconCache(cache);
      return { count: result.icons.length, missingOrigins: result.missingOrigins };
    })().catch(() => ({ count: 0, missingOrigins: [] })).finally(() => {
      if (iconFetches.get(origin) === task) iconFetches.delete(origin);
    });
    iconFetches.set(origin, task);
    return task;
  } catch {
    return Promise.resolve({ count: 0, missingOrigins: [] });
  }
}

async function rebuildMenus(): Promise<void> {
  await api.contextMenus.removeAll();
  const sites = (await loadSites()).filter((site) => site.name.trim() && isValidTemplate(site.url));
  if (sites.length === 0) return;

  const showIcons = SUPPORTS_MENU_ICONS && (await getMenuIconsEnabled());
  const cache = showIcons ? await loadIconCache() : {};
  createMenu({ id: ROOT_MENU_ID, title: 'EZerLookup', contexts: ['selection'] });

  for (const site of sites) {
    const candidates = cache[originOf(site.url) ?? ''] ?? [];
    const index = Math.min(Number(site.iconIndex) || 0, Math.max(0, candidates.length - 1));
    const dataUrl = candidates[index];
    createMenu({
      id: SITE_MENU_PREFIX + site.id,
      parentId: ROOT_MENU_ID,
      title: site.name,
      contexts: ['selection'],
      ...(showIcons && dataUrl ? { icons: { 16: dataUrl } } : {}),
    });
  }
}

async function openLookup(siteId: string, selection: string, sourceTab?: chrome.tabs.Tab) {
  const site = (await loadSites()).find((candidate: Site) => candidate.id === siteId);
  if (!site) return;
  await api.tabs.create({
    url: buildSearchUrl(site.url, selection),
    index: sourceTab?.index === undefined ? undefined : sourceTab.index + 1,
    openerTabId: sourceTab?.id,
  });
}

api.contextMenus.onClicked.addListener((info, tab) => {
  const id = String(info.menuItemId);
  if (!id.startsWith(SITE_MENU_PREFIX) || !info.selectionText) return;
  void openLookup(id.slice(SITE_MENU_PREFIX.length), info.selectionText, tab);
});

api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'fetch-icon-candidates' || typeof message.origin !== 'string') return;
  void fetchAndSaveIconCandidates(message.origin, message.force === true).then(sendResponse);
  return true;
});

api.action.onClicked.addListener(() => api.runtime.openOptionsPage());
api.runtime.onInstalled.addListener(async () => {
  await seedDefaultSites();
  await rebuildMenus();
});
api.runtime.onStartup.addListener(() => void rebuildMenus());
api.permissions.onAdded.addListener(() => void rebuildMenus());
onSettingsChanged(() => void rebuildMenus());
onIconCacheChanged(() => void rebuildMenus());

void seedDefaultSites().then(rebuildMenus);
