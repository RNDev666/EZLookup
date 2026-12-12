# EZLookup

EZLookup is a community modification of [EZLookup by RNDev](https://github.com/RNDev666/EZLookup). It keeps the selection context-menu workflow and settings-page style, with URL cleanup, drag reordering, favicon selection, and a magnifying-glass icon.

## Features

- Select text in a page, right-click, and choose a site from the EZLookup submenu.
- The site list starts empty. New sites are inserted at the top; drag rows to reorder them.
- Add a site from a search results URL. EZLookup suggests a name and prepares an editable search template.
- Choose from up to three distinct favicon candidates when available. Click the chosen icon again to reopen the picker.
- The Firefox context menu can show the chosen favicon. Favicon discovery runs only after adding a new site, opening its icon picker, or pressing Retry. It omits cookies, makes at most one homepage and three icon requests per discovery attempt, and caches successful and empty results.
- Site entries are stored in local extension storage; an existing EZLookup site list in sync storage is migrated once.
- Saved changes show a thin green outlined indicator.

## Add a site

Click **Add site**. Search for `EZLookup` in the part of the site you want to use, then paste the results URL here. This entry will search that same part of the site.

Review the generated URL and click **Save site**. EZLookup replaces the sample term with `%s` and removes common tracking and pagination parameters. Review the URL for any other filters you want to keep or remove. If EZLookup can't tell where the search term goes, edit the URL and put `%s` wherever the selected text should go.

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
3. Open the Extensions menu and select EZLookup to open its settings.

Temporary add-ons are removed when Firefox restarts. For persistent installation, the extension must be signed by Mozilla Add-ons.

## License and attribution

EZLookup is a fork of EZLookup by RNDev and is distributed under the Mozilla Public License 2.0 (MPL-2.0). The upstream repository is [RNDev666/EZLookup](https://github.com/RNDev666/EZLookup). See [LICENSE](LICENSE) for the license terms.
