import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSearchUrl, isValidTemplate, normalizeNewUrl } from './url.ts';

test('uses the sample value even when a familiar search key comes first', () => {
  const url = 'https://x.test/find?q=images&term=EZLookup&lang=en&country=US&category=books%2Fnew#results';
  const template = normalizeNewUrl(url);
  assert.ok(template);
  assert.equal(template, 'https://x.test/find?q=images&term=%s&lang=en&country=US&category=books%2Fnew#results');
  assert.equal(buildSearchUrl(template, 'a & b'),
    'https://x.test/find?q=images&term=a%20%26%20b&lang=en&country=US&category=books%2Fnew#results');
});

test('recognizes an encoded, lowercase path segment and keeps the search area', () => {
  assert.equal(
    normalizeNewUrl('https://x.test/images/%65zlookup?lang=en'),
    'https://x.test/images/%s?lang=en',
  );
});

test('clears common tracking and pagination on sample URLs', () => {
  assert.equal(
    normalizeNewUrl('https://x.test/images?term=EZLOOKUP&page=3&cursor=abc&utm_source=web&%6Fffset=20&lang=en'),
    'https://x.test/images?term=%s&lang=en',
  );
  assert.equal(normalizeNewUrl('https://x.test/EZLookup?page=3'), 'https://x.test/%s');
  assert.equal(normalizeNewUrl('https://x.test/EZLookup?page=images'), 'https://x.test/%s?page=images');
});

test('leaves manual templates intact', () => {
  assert.equal(normalizeNewUrl(' https://x.test/?q=%s&page=2 '), 'https://x.test/?q=%s&page=2');
});

test('does not guess with missing or ambiguous sample terms', () => {
  assert.equal(normalizeNewUrl('https://EZLookup.test/?EZLookup=prefixEZLookup#EZLookup'), null);
  assert.equal(normalizeNewUrl('https://x.test/find/EZLookup?term=EZLookup'), null);
  assert.equal(normalizeNewUrl('https://x.test/?term=EZLookup&term=ezlookup'), null);
  assert.equal(normalizeNewUrl('file:///EZLookup'), null);
});

test('substitutes the placeholder', () => {
  assert.equal(
    buildSearchUrl('https://www.imdb.com/find/?q=%s', 'Blade Runner'),
    'https://www.imdb.com/find/?q=Blade%20Runner',
  );
});

test('substitutes every placeholder', () => {
  assert.equal(buildSearchUrl('https://x.test/%s/%s', 'a b'), 'https://x.test/a%20b/a%20b');
});

test('appends when no placeholder is present', () => {
  assert.equal(buildSearchUrl('https://x.test/search?q=', 'cats'), 'https://x.test/search?q=cats');
});

test('collapses and trims whitespace', () => {
  assert.equal(buildSearchUrl('https://x.test/?q=%s', '  a \n\t b  '), 'https://x.test/?q=a%20b');
});

test('escapes characters that would break out of the query string', () => {
  assert.equal(buildSearchUrl('https://x.test/?q=%s', 'a&b=c#d'), 'https://x.test/?q=a%26b%3Dc%23d');
});

test('accepts http and https templates', () => {
  assert.ok(isValidTemplate('https://x.test/?q=%s'));
  assert.ok(isValidTemplate('http://x.test/?q=%s'));
});

test('rejects non-http schemes and junk', () => {
  assert.ok(!isValidTemplate('javascript:alert(1)//%s'));
  assert.ok(!isValidTemplate('file:///etc/passwd?%s'));
  assert.ok(!isValidTemplate('not a url'));
  assert.ok(!isValidTemplate(''));
});
