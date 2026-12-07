# Notes for AMO reviewers

The submitted XPI is built from TypeScript with esbuild. Source is included per AMO's source
code submission policy.

## Build environment

- Node.js 20 or newer (`node --version`)
- npm 10 or newer

## Steps to reproduce the submitted XPI

```
npm ci
npm run build:firefox
```

The reviewable, unminified output lands in `dist/firefox/`, which is exactly the contents of the
submitted package. `npm run package` wraps the same directory into `dist/ezlookup-firefox-<version>.zip` via
`web-ext build`.
The build is not minified: `build.mjs` only minifies when `NODE_ENV=production`, which the above
command does not set.

## Source map of the bundle

| Submitted file | Built from |
| --- | --- |
| `background.js` | `src/background.ts`, `src/storage.ts`, `src/favicon.ts`, `src/url.ts` |
| `options.js` | `src/options.ts`, `src/storage.ts`, `src/favicon.ts`, `src/url.ts` |
| `options.html` | copied verbatim from `public/` |
| `icons/icon-*.png` | rasterised from `assets/icon.svg` by `build.mjs` using sharp |
| `manifest.json` | copied from `manifest.firefox.json` |

## Why `<all_urls>` is an optional permission

It is declared under `optional_host_permissions`, never requested at install, and only requested
at runtime from the options page when the user ticks "Show favicons in the context menu". The
extension requests only the specific origins the user has configured (e.g.
`https://www.imdb.com/*`), never `<all_urls>` itself; the broad manifest entry exists because the
site list is user-defined and unknowable at build time. Unticking the box calls
`permissions.remove`.

It is used only to fetch `https://<origin>/favicon.ico` for the sites the user has configured, so that the
EZLookup submenu entries can show each site's icon. Firefox requires menu icons to be
extension-local or `data:` URLs, so the icon bytes must be fetched and re-encoded rather than
referenced remotely. When `/favicon.ico` 404s, it falls back to fetching `https://<origin>/`
itself and reading the `<link rel="icon">` from the returned HTML, since not every site keeps
its icon at that hardcoded path; the resolved icon URL (still on the same origin) is then
fetched the same way.

All of this happens in exactly one place — `fetchFaviconDataUrl` in `src/favicon.ts` — which
is called only from `refreshIconCache` in `src/background.ts`. There are no content scripts, no
`tabs` permission, no remote code execution, and no network requests other than those favicon
lookups, all confined to the origin the user configured. Results are cached in `storage.local`
and pruned when a site is removed.

## Data collection

None. `browser_specific_settings.gecko.data_collection_permissions.required` is `["none"]`.
Nothing is sent anywhere; the site list lives in `storage.sync` (the user's own Firefox account).
