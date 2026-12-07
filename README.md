# EZerLookup

EZerLookup is a community modification of [EZLookup by RNDev](https://github.com/RNDev666/EZLookup). It keeps the selection context-menu workflow and settings-page style, with URL cleanup, drag reordering, favicon selection, and a green-plus magnifying-glass icon.

## Features

- Select text in a page, right-click, and choose a site from the EZerLookup submenu.
- The site list starts empty. New sites are inserted at the top; drag rows to reorder them.
- Paste a search URL into a new row. EZerLookup suggests a name and normalizes the search placeholder while preserving unrelated query parameters. Existing rows are not rewritten.
- Choose from up to three distinct favicon candidates when available. Click the chosen icon again to reopen the picker.
- The Firefox context menu can show the chosen favicon. Favicon discovery runs only after adding a new site, opening its icon picker, or pressing Retry. It omits cookies, makes at most one homepage and three icon requests per discovery attempt, and caches successful and empty results.
- Site entries are stored in local extension storage; an existing EZerLookup site list in sync storage is migrated once.
- Saved changes show a thin green outlined indicator.

## Build

Use Node.js 20 or newer and npm 10 or newer:

```sh
npm ci
npm run build:firefox
```

The built Firefox extension is written to `dist/firefox`. To build the Chrome version, run `npm run build:chrome`; Chrome does not support per-item context-menu favicons.

## Load locally in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on…** and choose `dist/firefox/manifest.json`.
3. Open the Extensions menu and select EZerLookup to open its settings.

Temporary add-ons are removed when Firefox restarts. For persistent installation, the extension must be signed by Mozilla Add-ons.

## License and attribution

EZerLookup is a fork of EZLookup by RNDev and is distributed under the Mozilla Public License 2.0 (MPL-2.0). The upstream repository is [RNDev666/EZLookup](https://github.com/RNDev666/EZLookup). See [LICENSE](LICENSE) for the license terms.
