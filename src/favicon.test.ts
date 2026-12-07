import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faviconImageUrl, fetchFaviconDataUrl, originOf, originPermission } from './favicon.ts';

function imageResponse(body = new Uint8Array([1, 2, 3])): Response {
  return new Response(body, { status: 200, headers: { 'content-type': 'image/png' } });
}

test('derives the origin from a template', () => {
  assert.equal(originOf('https://www.imdb.com/find/?q=%s'), 'https://www.imdb.com');
  assert.equal(originOf('http://localhost:8080/s?q='), 'http://localhost:8080');
});

test('returns null for templates that are not valid http(s) URLs', () => {
  assert.equal(originOf('javascript:alert(1)//%s'), null);
  assert.equal(originOf('nonsense'), null);
  assert.equal(faviconImageUrl(''), null);
});

test('builds the favicon and permission URLs from the origin only', () => {
  assert.equal(faviconImageUrl('https://x.test/deep/path?q=%s'), 'https://x.test/favicon.ico');
  assert.equal(originPermission('https://x.test'), 'https://x.test/*');
});

test('fetchFaviconDataUrl uses /favicon.ico when it exists', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => imageResponse());
  const url = await fetchFaviconDataUrl('https://x.test');
  assert.equal(url, 'data:image/png;base64,AQID');
});

test('fetchFaviconDataUrl falls back to the page\'s <link rel="icon"> on a 404', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = String(input);
    if (url === 'https://x.test/favicon.ico') return new Response(null, { status: 404 });
    if (url === 'https://x.test')
      return new Response('<html><head><link rel="shortcut icon" href="/real.png"></head></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    if (url === 'https://x.test/real.png') return imageResponse();
    throw new Error(`unexpected fetch: ${url}`);
  });
  const url = await fetchFaviconDataUrl('https://x.test');
  assert.equal(url, 'data:image/png;base64,AQID');
});

test('fetchFaviconDataUrl gives up when neither the icon nor the page link resolve', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  assert.equal(await fetchFaviconDataUrl('https://x.test'), null);
});
