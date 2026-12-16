import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultRules, displayText, inspectLink, type Inspection } from '../src/inspect.ts';

const ids = (result: Inspection) => result.findings.map((f) => f.id);
const wrap = (url: string, host = 'outer.test') => 'https://' + host + '/?to=' + encodeURIComponent(url);

test('ordinary HTTPS links produce no findings and do not claim a safety verdict', () => {
  const result = inspectLink('https://www.example.org/docs?chapter=2#faq', 'Read more');
  assert.equal(result.domain, 'example.org');
  assert.equal(result.hostname, 'www.example.org');
  assert.equal(result.protocol, 'https');
  assert.equal(result.labelHost, undefined);
  assert.deepEqual(result.findings, []);
  assert.equal(result.cleanedUrl, result.url);
});

test('infers HTTPS for a bare host, a host with port and a network path', () => {
  assert.equal(inspectLink(' EXAMPLE.org/docs ').url, 'https://example.org/docs');
  assert.equal(inspectLink('EXAMPLE.org:8443/docs').url, 'https://example.org:8443/docs');
  assert.equal(inspectLink('//example.org/a').url, 'https://example.org/a');
  assert.equal(inspectLink('localhost:8080').domain, 'localhost');
  assert.equal(inspectLink('https://a.example.org./').domain, 'example.org');
});

test('rejects empty, ambiguous, malformed, oversized and non-web inputs', () => {
  const invalid = [
    '',
    ' ',
    'words',
    'not a url',
    '/relative-path',
    'https://',
    'https:///docs',
    'example.org,',
    '2026',
    '123456789',
    '3.14',
    'https://a..example',
    'https://example.org:70000',
    'example.org:invalid',
    'someone@example.org',
    'javascript:void(0)',
    'data:text/plain,example.org',
    'ftp://example.org',
    'file:///path',
    'mailto:someone@example.org',
    'chrome://settings',
    'https://example.org/' + 'a'.repeat(16_384),
  ];
  for (const input of invalid) assert.throws(() => inspectLink(input), Error, input.slice(0, 40));
});

test('matches displayed domains against the registrable domain, including multi-part and private suffixes', () => {
  const result = inspectLink('https://paypal.login-example.com/?utm_source=test', 'paypal.com');
  assert.equal(result.domain, 'login-example.com');
  assert.equal(result.labelHost, 'paypal.com');
  assert.equal(result.findings[0]?.id, 'mismatch');
  assert.equal(result.findings[0]?.severity, 'warning');
  assert.equal(inspectLink('https://x.y.example.co.uk').domain, 'example.co.uk');
  const tenants = inspectLink('https://one.github.io/file', 'https://two.github.io');
  assert.equal(tenants.domain, 'one.github.io');
  assert.deepEqual(ids(tenants), ['mismatch']);
});

test('recognizes domain claims in prose and avoids common label false positives', () => {
  assert.deepEqual(ids(inspectLink('example.com', 'Visit example.org!')), ['mismatch']);
  assert.deepEqual(ids(inspectLink('example.com', 'www.example.com')), []);
  assert.deepEqual(ids(inspectLink('docs.example.com', 'app.example.com')), ['subdomain']);
  assert.deepEqual(ids(inspectLink('example.org', 'Download report.pdf')), []);
  assert.deepEqual(ids(inspectLink('example.org', 'Contact me@example.com')), []);
  assert.deepEqual(ids(inspectLink('example.org', 'Open\nlink ➡️')), []);
  assert.deepEqual(ids(inspectLink('example.org', 'Go to https://EXAMPLE.ORG.')), []);
});

test('strips userinfo from every returned field and always discloses the change', () => {
  const result = inspectLink('https://alice:unwanted@example.org/?utm_medium=reminder', '', {
    formatting: false,
  });
  assert.doesNotMatch(JSON.stringify(result), /alice|unwanted/);
  assert.equal(result.cleanedUrl, 'https://example.org/');
  assert.equal(result.findings[0]?.id, 'userinfo');
  assert.equal(result.findings[0]?.severity, 'warning');
  assert.throws(() => inspectLink(wrap('https://alice:unwanted@example.net/')), /sign-in/);
  assert.throws(
    () => inspectLink('https://example.net/?a=https://test.org/&b=https://alice:unwanted@test.org/'),
    /sign-in/,
  );
});

test('decodes IDNs and distinguishes mixed-script lookalikes from ordinary international names', () => {
  const result = inspectLink('https://xn--bcher-kva.example/', 'bücher.example');
  assert.equal(result.unicodeHostname, 'bücher.example');
  assert.equal(result.hostname, 'xn--bcher-kva.example');
  assert.deepEqual(ids(result), ['unicode']);
  assert.deepEqual(ids(inspectLink('https://ｅxample.org/')), ['unicode']);
  const mixed = inspectLink('https://\u0440\u0430ypal.example/');
  assert.match(mixed.hostname, /^xn--/);
  assert.equal(mixed.findings[0]?.id, 'mixed-script');
  assert.equal(mixed.findings[0]?.severity, 'warning');
  assert.equal(inspectLink(mixed.url).unicodeHostname, mixed.unicodeHostname);
});

test('flags raw and encoded invisible text, making controls visible in display text', () => {
  assert.equal(displayText('a\u202eb\u200bc\n'), 'a[U+202E]b[U+200B]c[U+000A]');
  assert.equal(displayText('bücher.example'), 'bücher.example');
  assert.ok(ids(inspectLink('https://ex\u200bample.org/')).includes('invisible'));
  assert.ok(ids(inspectLink('https://example.org/%E2%80%AE')).includes('invisible'));
  assert.ok(ids(inspectLink('https://example.org/%EF%BB%BF%zz')).includes('invisible'));
  assert.ok(ids(inspectLink('https://example.org/', 'open\u2066link')).includes('invisible'));
});

test('recognizes numeric hosts, HTTP, nonstandard ports, domain-like prefixes and short links', () => {
  assert.deepEqual(ids(inspectLink('http://127.0.0.1:8080/')), ['ip', 'http', 'port']);
  assert.deepEqual(ids(inspectLink('127.0.0.1:8080/')), ['ip', 'port']);
  assert.deepEqual(ids(inspectLink('https://[::1]:443/')), ['ip']);
  assert.deepEqual(ids(inspectLink('https://0x7f000001/')), ['ip']);
  assert.deepEqual(ids(inspectLink('https://example.org.account.other.test')), ['decoy-domain']);
  assert.deepEqual(ids(inspectLink('https://a.b.c.d.example.org')), ['deep']);
  assert.deepEqual(ids(inspectLink('https://bit.ly/sample')), ['shortener']);
  assert.deepEqual(ids(inspectLink('https://%65xample.org/')), ['normalized']);
});

test('removes recognized query fields while preserving spelling, duplicates, encoding, fragments and unknown keys', () => {
  const result = inspectLink(
    'https://example.org/?utm_source=x&a=%2f%3D&utm_source=y&%66bclid=z&a=a+b&gCLID&ref=home#x?utm_test=a',
  );
  assert.deepEqual(result.trackers, ['utm_source', 'fbclid', 'gCLID']);
  assert.equal(result.cleanedUrl, 'https://example.org/?a=%2f%3D&a=a+b&ref=home#x?utm_test=a');
  assert.equal(
    inspectLink('example.org/?utm_source=abc#hello').cleanedUrl,
    'https://example.org/#hello',
  );
  assert.equal(inspectLink('example.org/?utm_campaign=abc#').cleanedUrl, 'https://example.org/#');
  assert.equal(inspectLink('example.org/?ref=home&source=docs').trackers.length, 0);
  assert.equal(inspectLink(result.cleanedUrl).cleanedUrl, result.cleanedUrl);
});

test('warns when removing a parameter might invalidate a signed URL', () => {
  const result = inspectLink('example.org/?a=a%20b&gclid=y&X-Amz-Signature=c%2fd');
  assert.equal(result.cleanedUrl, 'https://example.org/?a=a%20b&X-Amz-Signature=c%2fd');
  assert.equal(result.findings[0]?.severity, 'notice');
  assert.match(result.findings[0]!.detail, /signed/);
});

test('decodes chained, double-encoded, path and fragment URLs without resolving them', () => {
  const target = 'https://destination.test/?a=%26&b=2#details';
  const middle = wrap(target, 'middle.test');
  assert.deepEqual(inspectLink(wrap(middle)).embedded, [middle, target]);
  assert.deepEqual(inspectLink(wrap(encodeURIComponent(target))).embedded, [target]);
  assert.deepEqual(inspectLink('example.org/out/' + encodeURIComponent(target)).embedded, [target]);
  assert.deepEqual(inspectLink('example.org/#to=' + encodeURIComponent(target)).embedded, [target]);
  assert.deepEqual(inspectLink('example.org/?a=//one.example&b=https://one.example').embedded, [
    'https://one.example/',
  ]);
  assert.deepEqual(
    inspectLink('example.org/?a=javascript%3Avoid%280%29&b=mailto:someone@example.org').embedded,
    [],
  );
});

test('bounds nested URL work and marks partial scans', () => {
  const repeated =
    'https://example.org/?' +
    Array.from({ length: 10 }, (_, i) => 'q=https://d' + i + '.test').join('&');
  const result = inspectLink(repeated);
  assert.equal(result.embedded.length, 6);
  assert.ok(ids(result).includes('limit'));
  assert.ok(ids(inspectLink(wrap(wrap(wrap(wrap('https://target.test/')))))).includes('limit'));
  assert.ok(ids(inspectLink('example.org/?' + 'x=1&'.repeat(256))).includes('limit'));
});

test('individual rule switches disable their analysis and leave defaults intact', () => {
  const input = 'http://bücher.example:8888/?to=https://example.com/&fbclid=1';
  const settings = {
    formatting: false,
    embedded: false,
    unicode: false,
    mismatch: false,
    tracking: false,
  };
  const result = inspectLink(input, 'example.org', settings);
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.embedded, []);
  assert.deepEqual(result.trackers, []);
  assert.equal(result.labelHost, undefined);
  assert.equal(result.cleanedUrl, result.url);
  assert.ok(Object.values(defaultRules).every(Boolean));
  assert.deepEqual(ids(inspectLink(input, 'example.org', { formatting: false })), [
    'mismatch',
    'unicode',
    'embedded',
    'tracking',
  ]);
});
