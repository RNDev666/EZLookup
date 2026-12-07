# EZLookup

Select text on any page, right-click, and look it up on the sites you configured.

## Build

```
npm install
npm run build
```

Outputs `dist/chrome/` and `dist/firefox/`.

## Load it

- **Chrome** â€” `chrome://extensions` â†’ enable Developer mode â†’ *Load unpacked* â†’ `dist/chrome`
- **Firefox** â€” `about:debugging#/runtime/this-firefox` â†’ *Load Temporary Add-on* â†’ `dist/firefox/manifest.json`

## Configure

Click the toolbar button (or the extension's Options) to manage your site list. Each entry is a
name and a search URL where `%s` is replaced by the selected text:

```
https://www.imdb.com/find/?q=%s
```

A URL with no `%s` gets the text appended, so you can paste a search URL straight from the
address bar. Changes save as you type and the context menu rebuilds immediately. The list syncs
across signed-in browsers via `storage.sync`.

## Favicons

The options list shows each site's own `/favicon.ico`, loaded directly as an image — no extra
permission, no third-party icon service.

**Firefox only:** the *Show favicons in the context menu* toggle also puts them on the menu
entries. Chrome's `contextMenus` API has no per-item icon at all, so the toggle is hidden there.

Firefox requires menu icons to be extension-local or `data:` URLs — remote URLs are rejected, to
stop the menu from pinging the network. So enabling the toggle asks for permission to read the
favicon of each configured origin, then caches the bytes as data URLs in `storage.local` (pruned
when you remove a site). If `/favicon.ico` 404s, it falls back to fetching the site's homepage and
reading its `<link rel="icon">` instead, since not every site keeps its icon at the hardcoded
path. If neither resolves, that entry renders without an icon. The options list also switches to
the cached icon once it's fetched, so the preview benefits from the same fallback.

## Develop

```
npm run typecheck
npm test
npm run lint        # web-ext lint on the Firefox build
npm run package     # check, build and zip both stores' uploads into dist/
```

## Release

```
npm version patch   # or minor / major; also updates both manifests
npm run package
```

`npm run package` runs the typecheck, tests and `web-ext lint`, then writes:

- `dist/ezlookup-chrome-<version>.zip` — upload to the Chrome Web Store
- `dist/ezlookup-firefox-<version>.zip` — upload to addons.mozilla.org
- `dist/ezlookup-source.zip` — source code for the AMO review

The build stops if a manifest's version doesn't match `package.json`.

## Licence

[MPL-2.0](LICENSE)
