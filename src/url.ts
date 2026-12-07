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
