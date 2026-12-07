import {
  api,
  DEFAULT_SITES,
  getMenuIconsEnabled,
  loadIconCache,
  loadSites,
  newSite,
  onIconCacheChanged,
  saveSites,
  setMenuIconsEnabled,
  SUPPORTS_MENU_ICONS,
  type Site,
} from './storage.ts';
import { faviconImageUrl, originOf, originPermission } from './favicon.ts';
import { isValidTemplate } from './url.ts';

const list = document.getElementById('sites') as HTMLDivElement;
const status = document.getElementById('status') as HTMLSpanElement;
const iconsRow = document.getElementById('menu-icons-row') as HTMLLabelElement;
const iconsToggle = document.getElementById('menu-icons') as HTMLInputElement;

let sites: Site[] = [];
/** Favicons already fetched for the menu (Firefox only). Reused here so the preview can
 *  show a site's real icon even when it doesn't live at `/favicon.ico`. */
let iconCache: Record<string, string> = {};

function showStatus(message: string) {
  status.textContent = message;
  setTimeout(() => (status.textContent = ''), 1500);
}

async function persist() {
  await saveSites(sites);
  if (iconsToggle.checked) void requestSitePermissions();
  showStatus('Saved');
}

/** Host permission for each configured origin, so the background can fetch its favicon. */
function sitePermissions(): chrome.permissions.Permissions {
  const origins = sites
    .map((site) => originOf(site.url))
    .filter((origin) => origin !== null)
    .map(originPermission);
  return { origins: [...new Set(origins)] };
}

async function requestSitePermissions(): Promise<boolean> {
  const permissions = sitePermissions();
  if (permissions.origins?.length === 0) return true;
  return api.permissions.request(permissions);
}

function field(label: string, value: string, placeholder: string): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'field';

  const input = document.createElement('input');
  input.type = 'text';
  input.value = value;
  input.placeholder = placeholder;
  input.setAttribute('aria-label', label);

  const error = document.createElement('span');
  error.className = 'error';

  wrapper.append(input, error);
  return wrapper;
}

const inputOf = (wrapper: HTMLDivElement) => wrapper.querySelector('input') as HTMLInputElement;
const errorOf = (wrapper: HTMLDivElement) => wrapper.querySelector('.error') as HTMLSpanElement;

/**
 * Loads the site's favicon, falling back to a letter tile when there isn't one. Prefers the
 * cached icon (already resolved via its `<link rel="icon">` if `/favicon.ico` 404s) over the
 * raw `/favicon.ico` guess.
 */
function renderIcon(container: HTMLElement, site: Site) {
  const letter = (site.name.trim()[0] ?? '?').toUpperCase();
  container.replaceChildren(letter);

  const cached = iconCache[originOf(site.url) ?? ''];
  if (cached) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = cached;
    container.replaceChildren(img);
    return;
  }

  const src = faviconImageUrl(site.url);
  if (!src) return;

  const img = document.createElement('img');
  img.alt = '';
  img.addEventListener('load', () => container.replaceChildren(img));
  img.src = src;
}

function render() {
  list.replaceChildren();

  if (sites.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'No sites yet. Add one to get an EZLookup entry in your context menu.';
    list.append(empty);
    return;
  }

  for (const site of sites) {
    const row = document.createElement('div');
    row.className = 'site';

    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.setAttribute('aria-hidden', 'true');
    renderIcon(icon, site);

    const name = field('Site name', site.name, 'IMDb');
    inputOf(name).addEventListener('input', (event) => {
      site.name = (event.target as HTMLInputElement).value;
      renderIcon(icon, site);
      void persist();
    });

    const url = field('Search URL', site.url, 'https://www.imdb.com/find/?q=%s');
    inputOf(url).addEventListener('input', (event) => {
      const input = event.target as HTMLInputElement;
      const invalid = input.value !== '' && !isValidTemplate(input.value);
      errorOf(url).textContent = invalid ? 'Needs to be a full http(s) URL.' : '';
      input.setAttribute('aria-invalid', String(invalid));
      site.url = input.value;
      renderIcon(icon, site);
      void persist();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = '✕';
    remove.title = `Remove ${site.name || 'site'}`;
    remove.setAttribute('aria-label', `Remove ${site.name || 'site'}`);
    remove.addEventListener('click', () => {
      sites = sites.filter((candidate) => candidate.id !== site.id);
      render();
      void persist();
    });

    row.append(icon, name, url, remove);
    list.append(row);
  }
}

document.getElementById('add')!.addEventListener('click', () => {
  sites = [...sites, newSite()];
  render();
  (list.querySelector('.site:last-child input') as HTMLInputElement | null)?.focus();
});

document.getElementById('reset')!.addEventListener('click', async () => {
  if (!confirm('Replace your current list with the default sites?')) return;
  sites = DEFAULT_SITES.map(newSite);
  render();
  await persist();
});

iconsToggle.addEventListener('change', async () => {
  if (iconsToggle.checked && !(await requestSitePermissions())) {
    iconsToggle.checked = false;
    showStatus('Permission denied');
    return;
  }
  if (!iconsToggle.checked) await api.permissions.remove(sitePermissions());
  await setMenuIconsEnabled(iconsToggle.checked);
  showStatus('Saved');
});

void (async () => {
  sites = await loadSites();
  if (SUPPORTS_MENU_ICONS) iconCache = await loadIconCache();
  render();
  iconsRow.hidden = !SUPPORTS_MENU_ICONS;
  iconsToggle.checked = await getMenuIconsEnabled();
})();

// The background script fetches and caches icons asynchronously after permission is
// granted; re-render once it's done so the preview picks up the real icons.
onIconCacheChanged(async () => {
  iconCache = await loadIconCache();
  render();
});
