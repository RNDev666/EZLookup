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
import { originOf, originPermission, MAX_ICON_CANDIDATES } from './favicon.ts';
import { isValidTemplate, normalizeNewUrl } from './url.ts';

const list = document.getElementById('sites') as HTMLDivElement;
const status = document.getElementById('status') as HTMLSpanElement;
const iconsRow = document.getElementById('menu-icons-row') as HTMLLabelElement;
const iconsToggle = document.getElementById('menu-icons') as HTMLInputElement;

let sites: Site[] = [];
let iconCache: Record<string, string[]> = {};
const pendingIconOrigins: Record<string, string[]> = {};
const newSiteIds = new Set<string>();
const savingSiteIds = new Set<string>();
const iconFetchRequests = new Set<string>();
let persistQueue = Promise.resolve();
let statusSequence = 0;

function showStatus(message: string) {
  const sequence = ++statusSequence;
  status.textContent = message;
  status.dataset.state = message === 'Saved' ? 'saved' : 'error';
  status.classList.remove('dismissing');
  status.classList.add('visible');
  setTimeout(() => {
    if (sequence !== statusSequence) return;
    status.classList.add('dismissing');
    status.classList.remove('visible');
    setTimeout(() => {
      if (sequence !== statusSequence) return;
      status.textContent = '';
      status.classList.remove('dismissing');
      delete status.dataset.state;
    }, 500);
  }, 2250);
}

function persist(newSiteId?: string): Promise<void> {
  persistQueue = persistQueue.then(async () => {
    const snapshot = sites
      .filter((site) => !newSiteIds.has(site.id) || site.id === newSiteId)
      .map((site) => ({ ...site }));
    await saveSites(snapshot);
    if (newSiteId) newSiteIds.delete(newSiteId);
    showStatus('Saved');
  }).catch(() => showStatus('Could not save settings'));
  return persistQueue;
}

function requestIconDiscovery(origin: string | null, force = false): void {
  if (!SUPPORTS_MENU_ICONS || !origin) return;
  if (Object.hasOwn(iconCache, origin) && !force) return;
  if (iconFetchRequests.has(origin)) return;

  iconFetchRequests.add(origin);
  let permissionRequest: Promise<boolean>;
  try {
    permissionRequest = api.permissions.request({ origins: [originPermission(origin)] });
  } catch {
    iconFetchRequests.delete(origin);
    showStatus('Could not request icon permission');
    setTimeout(renderPreservingFocus, 0);
    return;
  }
  void permissionRequest.then(async (granted) => {
    if (!granted) {
      showStatus('Icon permission denied');
      return;
    }
    const result = await api.runtime.sendMessage({ type: 'fetch-icon-candidates', origin, force });
    if (Array.isArray(result?.missingOrigins) && result.missingOrigins.length) {
      pendingIconOrigins[origin] = result.missingOrigins;
    } else {
      delete pendingIconOrigins[origin];
    }
    setTimeout(renderPreservingFocus, 0);
  }).catch(() => showStatus('Could not fetch site icon'))
    .finally(() => {
      iconFetchRequests.delete(origin);
      setTimeout(renderPreservingFocus, 0);
    });
}

function sitePermissions(): chrome.permissions.Permissions {
  const origins = sites
    .map((site) => originOf(site.url))
    .filter((origin): origin is string => origin !== null)
    .map(originPermission);
  return { origins: [...new Set(origins)] };
}

async function requestSitePermissions(): Promise<boolean> {
  const permissions = sitePermissions();
  if (!permissions.origins?.length) return true;
  return api.permissions.request(permissions);
}

function suggestName(url: string): string {
  try {
    const labels = new URL(url.replaceAll('%s', 'search')).hostname
      .toLowerCase().replace(/^www\d*\./, '').split('.').filter(Boolean);
    if (!labels.length) return '';
    const lastTwo = labels.slice(-2).join('.');
    const suffixes = new Set([
      'co.uk', 'org.uk', 'ac.uk', 'com.au', 'net.au', 'co.nz', 'co.jp', 'com.br', 'com.mx', 'co.in',
    ]);
    const label = labels[Math.max(0, labels.length - (suffixes.has(lastTwo) ? 3 : 2))];
    if (!label) return '';
    return label.replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, (letter) => letter.toUpperCase());
  } catch {
    return '';
  }
}

function field(label: string, value: string, placeholder: string) {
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
  return { wrapper, input, error };
}

function candidatesFor(site: Site): string[] {
  return iconCache[originOf(site.url) ?? ''] ?? [];
}

function sendIconMessage(origin: string): void {
  iconFetchRequests.add(origin);
  renderPreservingFocus();
  void api.runtime.sendMessage({ type: 'fetch-icon-candidates', origin, force: true })
    .then((result) => {
      if (Array.isArray(result?.missingOrigins) && result.missingOrigins.length) {
        pendingIconOrigins[origin] = result.missingOrigins;
      } else {
        delete pendingIconOrigins[origin];
      }
    })
    .catch(() => showStatus('Could not fetch site icon'))
    .finally(() => {
      iconFetchRequests.delete(origin);
      renderPreservingFocus();
    });
}

function addMissingIconPermissionButton(choices: HTMLDivElement, origin: string, missing: string[]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-retry';
  button.textContent = 'Allow icon host access';
  button.addEventListener('click', () => {
    void api.permissions.request({ origins: missing.map(originPermission) }).then((granted) => {
      if (!granted) {
        showStatus('Icon permission denied');
        return;
      }
      delete pendingIconOrigins[origin];
      sendIconMessage(origin);
    }).catch(() => showStatus('Could not request icon permission'));
  });
  choices.append(button);
}

function makeIcon(site: Site): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon';
  button.setAttribute('aria-label', `Choose icon for ${site.name || 'site'}`);
  button.title = 'Choose favicon';
  button.textContent = (site.name.trim()[0] ?? '?').toUpperCase();
  const candidates = candidatesFor(site);
  const index = Math.min(Number(site.iconIndex) || 0, Math.max(0, candidates.length - 1));
  if (candidates[index]) {
    const image = document.createElement('img');
    image.alt = '';
    image.src = candidates[index];
    button.replaceChildren(image);
  }
  return button;
}

function makeIconChoices(site: Site): HTMLDivElement {
  const choices = document.createElement('div');
  choices.className = 'icon-choices';
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', `Available icons for ${site.name || 'site'}`);
  const origin = originOf(site.url);
  const candidates = candidatesFor(site).slice(0, MAX_ICON_CANDIDATES);
  const missing = pendingIconOrigins[origin ?? ''] ?? [];
  const fetching = origin !== null && iconFetchRequests.has(origin);
  const attempted = origin !== null && Object.hasOwn(iconCache, origin);

  if (candidates.length < 2) {
    const note = document.createElement('span');
    note.className = 'icon-note';
    note.textContent = candidates.length
      ? 'Only one site icon was found.'
      : missing.length
        ? 'The site lists icons hosted on another domain.'
        : fetching
          ? 'Fetching icon choices…'
          : attempted
            ? 'No icons were found.'
            : 'Icon choices have not been fetched yet.';
    choices.append(note);
    if (missing.length && origin) {
      addMissingIconPermissionButton(choices, origin, missing);
    } else if (attempted && !fetching && origin) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'icon-retry';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => requestIconDiscovery(origin, true));
      choices.append(retry);
    }
    return choices;
  }

  candidates.forEach((src, index) => {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'icon-choice';
    choice.title = `Use icon ${index + 1}`;
    choice.setAttribute('aria-label', `Use icon ${index + 1}`);
    choice.setAttribute('aria-pressed', String((Number(site.iconIndex) || 0) === index));
    const image = document.createElement('img');
    image.alt = '';
    image.src = src;
    choice.append(image);
    choice.addEventListener('click', () => {
      site.iconIndex = index;
      render();
      if (!newSiteIds.has(site.id)) void persist();
    });
    choices.append(choice);
  });
  if (missing.length && origin) {
    const note = document.createElement('span');
    note.className = 'icon-note';
    note.textContent = 'More icons are hosted on another domain.';
    choices.append(note);
    addMissingIconPermissionButton(choices, origin, missing);
  }
  return choices;
}

function updateFocusAndPickersAfterRender(
  activeSiteId: string | undefined,
  ariaLabel: string | null,
  start: number | null,
  end: number | null,
  openPickers: Set<string>,
) {
  for (const row of Array.from(list.querySelectorAll<HTMLDivElement>('.site'))) {
    if (openPickers.has(row.dataset.siteId ?? '')) {
      const picker = row.querySelector<HTMLDivElement>('.icon-choices');
      if (picker) picker.hidden = false;
    }
  }
  if (!activeSiteId || !ariaLabel) return;
  const row = Array.from(list.querySelectorAll<HTMLDivElement>('.site'))
    .find((candidate) => candidate.dataset.siteId === activeSiteId);
  const target = Array.from(row?.querySelectorAll<HTMLElement>('input, button') ?? [])
    .find((candidate) => candidate.getAttribute('aria-label') === ariaLabel);
  if (!target) return;
  target.focus({ preventScroll: true });
  if (target instanceof HTMLInputElement && start !== null && end !== null) {
    try { target.setSelectionRange(start, end); } catch { /* Ignore unsupported selections. */ }
  }
}

function render(): void {
  list.replaceChildren();
  if (!sites.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'No sites yet. Add one to get an EZLookup entry in your context menu.';
    list.append(empty);
    return;
  }

  for (const site of sites) {
    const isNew = newSiteIds.has(site.id);
    const isSaving = savingSiteIds.has(site.id);
    const row = document.createElement('div');
    row.className = 'site';
    row.dataset.siteId = site.id;

    if (isNew) {
      const note = document.createElement('p');
      note.className = 'add-site-note';
      note.id = `add-site-note-${site.id}`;
      note.append('Search for ');
      const sample = document.createElement('code');
      sample.textContent = 'EZLookup';
      note.append(sample, ' in the part of the site you want to use, then paste the results URL here. This entry will search that same part of the site.');
      row.append(note);
    }

    const leading = document.createElement('div');
    leading.className = 'leading';
    const drag = document.createElement('button');
    drag.type = 'button';
    drag.className = 'drag-handle';
    drag.draggable = true;
    drag.textContent = '⋮⋮';
    drag.title = 'Drag to reorder';
    drag.setAttribute('aria-label', `Drag to reorder ${site.name || 'site'}`);

    const icon = makeIcon(site);
    const choices = makeIconChoices(site);
    choices.hidden = true;
    icon.addEventListener('click', () => {
      choices.hidden = !choices.hidden;
      if (!choices.hidden) requestIconDiscovery(originOf(site.url));
    });
    if (!isNew) leading.append(drag);
    leading.append(icon);

    const name = field('Site name', site.name, 'IMDb');
    const url = field('Search URL', site.url, isNew
      ? 'https://www.imdb.com/find/?q=EZLookup'
      : 'https://www.imdb.com/find/?q=%s');
    name.input.disabled = isSaving;
    url.input.disabled = isSaving;
    url.error.id = `search-url-error-${site.id}`;
    url.input.setAttribute('aria-describedby', isNew
      ? `add-site-note-${site.id} ${url.error.id}`
      : url.error.id);
    const refreshIcon = () => {
      const nextIcon = makeIcon(site);
      icon.replaceChildren(...Array.from(nextIcon.childNodes));
      if (!candidatesFor(site).length) icon.textContent = (site.name.trim()[0] ?? '?').toUpperCase();
      icon.setAttribute('aria-label', `Choose icon for ${site.name || 'site'}`);
      icon.title = `Choose favicon for ${site.name || 'site'}`;
    };
    const suggestNameForNewEntry = () => {
      if (!newSiteIds.has(site.id) || (site.autoName === false && site.name.trim()) || !isValidTemplate(site.url)) return;
      const suggested = suggestName(site.url);
      if (!suggested) return;
      site.name = suggested;
      name.input.value = suggested;
      icon.setAttribute('aria-label', `Choose icon for ${suggested}`);
      icon.title = `Choose favicon for ${suggested}`;
    };
    const updateUrlValidation = (required = false) => {
      const value = url.input.value.trim();
      let message = '';
      if (required && !value) {
        message = 'Enter a search URL.';
      } else if (value && !isValidTemplate(isNew ? value : url.input.value)) {
        message = 'Needs to be a full http(s) URL.';
      } else if (value && isNew && normalizeNewUrl(value) === null) {
        message = 'Paste a results URL containing EZLookup once, or put %s where the search term belongs.';
      }
      url.error.textContent = message;
      url.input.setAttribute('aria-invalid', String(Boolean(message)));
    };
    updateUrlValidation();

    name.input.addEventListener('input', (event) => {
      site.name = (event.target as HTMLInputElement).value;
      if (newSiteIds.has(site.id)) site.autoName = false;
      icon.setAttribute('aria-label', `Choose icon for ${site.name || 'site'}`);
      icon.title = `Choose favicon for ${site.name || 'site'}`;
      if (!candidatesFor(site).length) icon.textContent = (site.name.trim()[0] ?? '?').toUpperCase();
      if (!isNew) void persist();
    });

    url.input.addEventListener('input', (event) => {
      const value = url.input.value;
      const pastedTemplate = isNew && (event as InputEvent).inputType === 'insertFromPaste'
        ? normalizeNewUrl(value)
        : null;
      site.url = pastedTemplate ?? value;
      if (pastedTemplate !== null) url.input.value = pastedTemplate;
      updateUrlValidation();
      suggestNameForNewEntry();
      refreshIcon();
      if (!isNew) void persist();
    });

    url.input.addEventListener('blur', () => {
      if (!isNew) return;
      const template = normalizeNewUrl(url.input.value);
      if (template === null) return;
      site.url = url.input.value = template;
      suggestNameForNewEntry();
      updateUrlValidation();
      refreshIcon();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = '✕';
    remove.title = `Remove ${site.name || 'site'}`;
    remove.disabled = isSaving;
    remove.setAttribute('aria-label', isNew ? 'Discard new site' : `Remove ${site.name || 'site'}`);
    remove.addEventListener('click', () => {
      sites = sites.filter((candidate) => candidate.id !== site.id);
      newSiteIds.delete(site.id);
      render();
      if (!isNew) void persist();
    });

    row.addEventListener('dragstart', (event) => {
      if (!(event.target instanceof HTMLElement) || !event.target.closest('.drag-handle')) {
        event.preventDefault();
        return;
      }
      if (!event.dataTransfer) return;
      row.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', site.id);
    });
    row.addEventListener('dragend', () => {
      row.classList.remove('dragging');
      list.querySelectorAll('.drag-over').forEach((node) => node.classList.remove('drag-over'));
    });
    row.addEventListener('dragover', (event) => {
      if (isNew) return;
      event.preventDefault();
      row.classList.add('drag-over');
    });
    row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
    row.addEventListener('drop', (event) => {
      if (isNew) return;
      event.preventDefault();
      row.classList.remove('drag-over');
      const draggedId = event.dataTransfer?.getData('text/plain');
      const from = sites.findIndex((candidate) => candidate.id === draggedId);
      const to = sites.findIndex((candidate) => candidate.id === site.id);
      if (from < 0 || to < 0 || from === to) return;
      const [moved] = sites.splice(from, 1);
      if (!moved) return;
      const rect = row.getBoundingClientRect();
      const targetIndex = sites.findIndex((candidate) => candidate.id === site.id);
      const insertAt = targetIndex + (event.clientY > rect.top + rect.height / 2 ? 1 : 0);
      sites.splice(Math.max(0, Math.min(insertAt, sites.length)), 0, moved);
      render();
      void persist();
    });

    row.append(leading, name.wrapper, url.wrapper, remove, choices);
    if (isNew) {
      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'primary save-site';
      save.textContent = 'Save site';
      save.setAttribute('aria-label', 'Save site');
      save.disabled = isSaving;
      save.addEventListener('click', async () => {
        const template = normalizeNewUrl(url.input.value);
        if (template === null) {
          updateUrlValidation(true);
          url.input.focus();
          return;
        }

        site.url = url.input.value = template;
        suggestNameForNewEntry();
        savingSiteIds.add(site.id);
        save.disabled = name.input.disabled = url.input.disabled = remove.disabled = true;
        requestIconDiscovery(originOf(template));
        await persist(site.id);
        savingSiteIds.delete(site.id);
        renderPreservingFocus();
      });
      row.append(save);
    }
    list.append(row);
  }
}

function renderPreservingFocus(): void {
  const active = document.activeElement;
  const activeRow = active instanceof HTMLElement ? active.closest<HTMLElement>('.site') : null;
  const activeSiteId = activeRow?.dataset.siteId;
  const ariaLabel = active instanceof HTMLElement ? active.getAttribute('aria-label') : null;
  const start = active instanceof HTMLInputElement ? active.selectionStart : null;
  const end = active instanceof HTMLInputElement ? active.selectionEnd : null;
  const openPickers = new Set(Array.from(list.querySelectorAll<HTMLDivElement>('.site'))
    .filter((row) => !row.querySelector<HTMLDivElement>('.icon-choices')?.hidden)
    .map((row) => row.dataset.siteId ?? ''));
  render();
  updateFocusAndPickersAfterRender(activeSiteId, ariaLabel, start, end, openPickers);
}

document.getElementById('add')!.addEventListener('click', () => {
  const site = newSite();
  sites = [site, ...sites];
  newSiteIds.add(site.id);
  render();
  list.querySelector<HTMLInputElement>('.site:first-child input[aria-label="Search URL"]')?.focus();
});

document.getElementById('reset')!.addEventListener('click', async () => {
  if (!confirm('Remove all saved sites?')) return;
  sites = DEFAULT_SITES.map(newSite);
  newSiteIds.clear();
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

onIconCacheChanged(async () => {
  iconCache = await loadIconCache();
  renderPreservingFocus();
});
