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

function decodeUrlPart(part: string): string {
  try { return decodeURIComponent(part); } catch { return part; }
}

/** Creates a template from one sample term while preserving the site's search area. */
export function normalizeNewUrl(input: string): string | null {
  const url = input.trim();
  if (!isValidTemplate(url)) return null;
  if (url.includes('%s')) return url;

  // Work with the original URL text so retained values and separators keep their encoding.
  const parts = /^(https?:\/\/[^/?#\\]+)([^?#]*)(?:\?([^#]*))?(#.*)?$/i.exec(url);
  if (!parts) return null;
  const [, origin, path = '', query, fragment = ''] = parts;
  let matches = 0;
  const isSample = (part: string) => decodeUrlPart(part).toLowerCase() === 'ezlookup';
  const replaceSample = (part: string) => {
    if (!isSample(part)) return part;
    matches += 1;
    return '%s';
  };

  const templatePath = path.split('/').map(replaceSample).join('/');
  const params = [];
  for (const param of query?.split('&') ?? []) {
    const equals = param.indexOf('=');
    const key = decodeUrlPart(equals < 0 ? param : param.slice(0, equals)).toLowerCase();
    const value = equals < 0 ? '' : param.slice(equals + 1);
    if (equals >= 0 && isSample(value)) {
      params.push(param.slice(0, equals + 1) + replaceSample(value));
    } else if (!/^(utm_.+|gclid|fbclid|msclkid|cursor|page_?token|next_?page_?token)$/.test(key)
        && !(/^(page|offset)$/.test(key) && /^\d+$/.test(decodeUrlPart(value)))) {
      params.push(param);
    }
  }
  if (matches !== 1) return null;
  return origin + templatePath + (params.length ? `?${params.join('&')}` : '') + fragment;
}
