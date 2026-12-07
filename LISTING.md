# AMO listing copy

Paste-ready text for the addons.mozilla.org submission form. Keep this file in sync with the
listing so a future version doesn't drift from what is published.

## Name

EZLookup

## Slug

`ezlookup` → https://addons.mozilla.org/firefox/addon/ezlookup/

## Summary (250 char max)

> Select text, right-click, and look it up on the sites you care about. Set up YouTube, IMDb,
> Wikipedia or any site with a search URL, and each one gets its own entry in an EZLookup
> submenu. Results open in a new tab next to the one you were on.

## Description

> **Search any site from the text you've already selected.**
>
> Highlight a word or phrase on any page, right-click, and hover *EZLookup* — every site you've
> set up is listed there. Pick one and the search opens in a new tab right beside the page you
> came from.
>
> **Set up any site in seconds.** A site is just a name and its search URL, with `%s` where the
> selected text goes:
>
> - IMDb — `https://www.imdb.com/find/?q=%s`
> - YouTube — `https://www.youtube.com/results?search_query=%s`
>
> Leave the `%s` off and the text is appended instead, so you can paste a search URL straight
> from your address bar and it just works. YouTube, IMDb, Google and Wikipedia are set up for you
> out of the box; change or remove them freely.
>
> **Built to stay out of the way.**
>
> - Your site list syncs across every Firefox you're signed in to.
> - Optionally show each site's favicon next to its menu entry.
> - No content scripts, no tracking, no analytics, no remote code. Nothing is sent anywhere.
> - Fully open source under the MPL-2.0.

## Categories (pick 2)

- Search Tools
- Other

## Tags

`search`, `context-menu`, `productivity`, `lookup`, `right-click`

## License

Mozilla Public License 2.0 (MPL-2.0)

## Privacy policy

> EZLookup does not collect, transmit, or share any personal data.
>
> **What is stored.** The list of sites you configure is saved using Firefox's extension storage
> and synced through your own Firefox Account, the same way your bookmarks are. It is never sent
> to the developer or any third party. If you enable favicons in the context menu, the icon
> images are cached locally on your device and removed when you remove the site.
>
> **What is sent over the network.** Nothing, with two exceptions, both of which you trigger:
> choosing a site from the EZLookup menu opens that site's own search URL in a new tab, and
> enabling context-menu favicons downloads `/favicon.ico` from the sites you configured — or,
> if a site doesn't have one there, its homepage, to read the icon it links to instead. There
> are no analytics, no telemetry, no error reporting, and no remote code.
>
> **Permissions.** Access to your sites' data is optional and off by default. It is requested
> only when you tick "Show favicons in the context menu", and only for the specific sites you
> configured — never for all websites. Unticking the box revokes it.

## Notes to reviewer

> The package is built from TypeScript with esbuild; full source is attached, and REVIEWERS.md at
> the archive root has the build steps, a map from each bundled file to its sources, and the
> justification for the optional host permission. `npm ci && npm run build:firefox` reproduces
> `dist/firefox/`, which is exactly the submitted package.
>
> Summary of the optional permission: `<all_urls>` is declared under `optional_host_permissions`
> only. It is never requested at install. When the user enables the favicon toggle in the options
> page, the extension calls `permissions.request` with just the origins in their own site list.
> It is used to `fetch` each origin's `/favicon.ico`, falling back to that origin's homepage and
> its `<link rel="icon">` when the former 404s (`fetchFaviconDataUrl` in `src/favicon.ts`). There
> are no content scripts and no other network activity.

## Screenshots to capture

AMO shows these on the listing; take them at 1280×800 and upload in this order.

1. The context menu open on selected text, with the EZLookup submenu expanded showing favicons.
2. The options page with several sites configured.
3. A result tab opened next to the source tab.
