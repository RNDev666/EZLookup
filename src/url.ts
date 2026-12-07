/** Builds a search URL for `text` from a site's URL template. */
export function buildSearchUrl(template: string, text: string): string {
  const query = encodeURIComponent(text.trim().replace(/\s+/g, ' '));
  // A template without a placeholder is treated as a prefix, so pasting
  // "https://example.com/search?q=" straight from the address bar works.
  return template.includes('%s')
    ? template.replaceAll('%s', query)
    : template + query;
}

/** Only http(s) templates are allowed, so a bad entry can't smuggle in a javascript: URL. */
export function isValidTemplate(template: string): boolean {
  try {
    const { protocol } = new URL(template.replace('%s', 'x'));
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/** Normalizes a URL pasted into a new site row without disturbing other query parameters. */
export function normalizeNewUrl(url: string): string {
  if (url.includes('%s')) return url;

  const hashIndex = url.indexOf('#');
  const base = hashIndex < 0 ? url : url.slice(0, hashIndex);
  const fragment = hashIndex < 0 ? '' : url.slice(hashIndex);
  const queryIndex = base.indexOf('?');
  if (queryIndex < 0) return `${base}${base.endsWith('/') ? '' : '/'}%s${fragment}`;

  const beforeQuery = base.slice(0, queryIndex);
  const params = base.slice(queryIndex + 1).split('&');
  const searchKeys = new Set([
    'q', 'query', 'search', 'search_query', 'searchquery', 'searchstr', 'search_term',
    'searchterm', 'term', 'text', 'phrase', 'keyword', 'keywords', 'find', 's', 'k', '_nkw',
  ]);
  const searchIndex = params.findIndex((param) => {
    const equalsIndex = param.indexOf('=');
    if (equalsIndex < 0) return false;
    let key = param.slice(0, equalsIndex).replace(/\+/g, ' ');
    try { key = decodeURIComponent(key); } catch { /* Keep the undecoded key. */ }
    return searchKeys.has(key.toLowerCase());
  });

  if (searchIndex >= 0) {
    const searchParam = params[searchIndex];
    if (!searchParam) return url;
    const equalsIndex = searchParam.indexOf('=');
    params[searchIndex] = `${searchParam.slice(0, equalsIndex + 1)}%s`;
    return `${beforeQuery}?${params.join('&')}${fragment}`;
  }

  const query = base.slice(queryIndex + 1);
  const separator = query === '' || query.endsWith('&') ? '' : '&';
  return `${base}${separator}q=%s${fragment}`;
}
