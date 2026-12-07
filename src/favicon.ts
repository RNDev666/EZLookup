import { api } from './storage.ts';
import { isValidTemplate } from './url.ts';

const MAX_ICON_BYTES = 64 * 1024;
export const MAX_ICON_CANDIDATES = 3;

export interface IconCandidatesResult {
  icons: string[];
  missingOrigins: string[];
}

export function originOf(template: string): string | null {
  if (!isValidTemplate(template)) return null;
  return new URL(template.replaceAll('%s', 'x')).origin;
}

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

function iconLinks(html: string, pageUrl: string): string[] {
  const hrefs: string[] = [];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const attribute = (name: string) => {
      const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
      return match?.[1] ?? match?.[2] ?? match?.[3] ?? '';
    };
    const rel = attribute('rel');
    if (!/(?:^|\s)(?:shortcut\s+)?icon(?:\s|$)|apple-touch-icon/i.test(rel)) continue;
    const href = attribute('href');
    if (!href) continue;
    try { hrefs.push(new URL(href, pageUrl).href); } catch { /* Ignore malformed icon URLs. */ }
  }
  return hrefs;
}

async function fetchIcon(url: string, force: boolean): Promise<string | null> {
  try {
    const response = await fetch(url, {
      cache: force ? 'reload' : 'default',
      credentials: 'omit',
      redirect: 'follow',
    });
    const contentType = response.headers.get('content-type')?.split(';')[0] ?? '';
    const isIco = /\.ico(?:$|\?)/i.test(url);
    const isImage = contentType.startsWith('image/') ||
      (isIco && (!contentType || contentType === 'application/octet-stream'));
    if (!response.ok || !isImage) return null;

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_ICON_BYTES) return null;
    return toDataUrl(bytes, contentType.startsWith('image/') ? contentType : 'image/x-icon');
  } catch {
    return null;
  }
}

/** Fetches up to three favicon candidates, without cookies, only after an explicit UI action. */
export async function fetchFaviconCandidates(
  origin: string,
  force = false,
): Promise<IconCandidatesResult> {
  let links: string[] = [];
  try {
    const page = await fetch(origin, {
      cache: force ? 'reload' : 'default',
      credentials: 'omit',
      redirect: 'follow',
    });
    if (page.ok) links = iconLinks(await page.text(), page.url || `${origin}/`);
  } catch { /* Try common favicon paths if the homepage cannot be read. */ }

  const fallbacks = [
    `${origin}/favicon.ico`,
    `${origin}/favicon.png`,
    `${origin}/apple-touch-icon.png`,
    `${origin}/apple-touch-icon-precomposed.png`,
  ];
  const sameOriginLinks: string[] = [];
  const accessibleExternalLinks: string[] = [];
  const missingOrigins = new Set<string>();
  for (const href of links) {
    try {
      const iconOrigin = new URL(href).origin;
      if (iconOrigin === origin) {
        sameOriginLinks.push(href);
      } else if (await api.permissions.contains({ origins: [originPermission(iconOrigin)] })) {
        accessibleExternalLinks.push(href);
      } else {
        missingOrigins.add(iconOrigin);
      }
    } catch { /* Ignore malformed URLs. */ }
  }

  const urls = [...new Set([...sameOriginLinks, ...accessibleExternalLinks, ...fallbacks])]
    .slice(0, MAX_ICON_CANDIDATES);
  const icons = await Promise.all(urls.map((url) => fetchIcon(url, force)));
  return {
    icons: [...new Set(icons.filter((icon): icon is string => icon !== null))].slice(0, MAX_ICON_CANDIDATES),
    missingOrigins: [...missingOrigins],
  };
}

/** Backward-compatible single-icon helper retained for upstream source tests and callers. */
export async function fetchFaviconDataUrl(origin: string): Promise<string | null> {
  return (await fetchFaviconCandidates(origin)).icons[0] ?? null;
}
