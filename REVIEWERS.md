# Notes for Firefox Add-ons reviewers

The extension is built from TypeScript with esbuild. The full source is included per AMO's source-code submission policy.

## Build

Use Node.js 20 or newer and npm 10 or newer:

```sh
npm ci
npm run build:firefox
```

The unminified Firefox package output is `dist/firefox/`.

## Bundle source map

| Built file | Source |
| --- | --- |
| `background.js` | `src/background.ts`, `src/storage.ts`, `src/favicon.ts`, `src/url.ts` |
| `options.js` | `src/options.ts`, `src/storage.ts`, `src/favicon.ts`, `src/url.ts` |
| `options.html` | `public/options.html` |
| `icons/icon-*.png` | Rasterized from `assets/icon.svg` by `build.mjs` using sharp |
| `manifest.json` | `manifest.firefox.json` |

## Optional host permissions and network requests

`<all_urls>` is declared as an optional host permission only and is never requested at installation. The options page requests access for the specific site origin when a user adds a URL, opens that site's icon picker, retries icon discovery, or enables menu favicons for configured sites.

An explicit icon-discovery attempt fetches the site's homepage and up to three icon URLs. Requests omit cookies. Successful icon candidates and empty results are cached in local extension storage. Context-menu rebuilds and page selection do not trigger network requests. Retry bypasses the browser HTTP cache for a fresh attempt. A linked icon on a separate host can prompt for a separate, specific host permission.

There are no content scripts, no remote code, no telemetry, and no analytics. The site list is stored locally; an existing EZerLookup site list in sync storage is migrated once.

## Data collection

None. `browser_specific_settings.gecko.data_collection_permissions.required` is `["none"]`.
