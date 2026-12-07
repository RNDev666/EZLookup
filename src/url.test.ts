import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSearchUrl, isValidTemplate } from './url.ts';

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
