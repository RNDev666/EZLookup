import { isValidTemplate } from './url.ts';

/** Refuse anything bigger than this so a hostile favicon can't bloat extension storage. */
const MAX_ICON_BYTES = 64 * 1024;

export function originOf(template: string): string | null {
  if (!isValidTemplate(template)) return null;
  return new URL(template.replace('%s', 'x')).origin;
}

/** Direct `<img src>` for the options page — no fetch, so no host permission needed. */
export function faviconImageUrl(template: string): string | null {
  const origin = originOf(template);
  return origin && `${origin}/favicon.ico`;
}

export function originPermission(origin: string): string {
  return `${origin}/*`;
}

function toDataUrl(bytes: Uint8Array, contentType: string): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return `data:${contentType};base64,${btoa(binary)}`;
}

/** First `<link rel="...icon...">` href in a page's HTML, or null if it has none. */
function iconLinkHref(html: string): string | null {
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/\brel\s*=\s*["']?[^"'>]*\bicon\b/i.test(tag)) continue;
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (href) return href;
  }
  return null;
}

async function fetchIcon(url: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const response = await fetch(url, { cache: 'force-cache' });
  const contentType = response.headers.get('content-type')?.split(';')[0] ?? '';
  if (!response.ok || !contentType.startsWith('image/')) return null;

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_ICON_BYTES) return null;

  return { bytes, contentType };
}

/**
 * Fetches a site's favicon as a data URL. Firefox menu icons must be extension-local
 * or `data:`, and a fetched favicon has no CORS headers, so this needs host permission
 * for the origin and returns null when that is missing.
 *
 * Falls back to the `<link rel="icon">` on the site's homepage when `/favicon.ico` 404s,
 * since not every site keeps its icon at the hardcoded path.
 */
export async function fetchFaviconDataUrl(origin: string): Promise<string | null> {
  try {
    const direct = await fetchIcon(`${origin}/favicon.ico`);
    if (direct) return toDataUrl(direct.bytes, direct.contentType);

    const page = await fetch(origin, { cache: 'force-cache' });
    const href = page.ok ? iconLinkHref(await page.text()) : null;
    if (!href) return null;

    const linked = await fetchIcon(new URL(href, origin).toString());
    return linked ? toDataUrl(linked.bytes, linked.contentType) : null;
  } catch {
    return null;
  }
}
