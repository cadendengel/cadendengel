// Tests www-redirect.js the way CloudFront runs it: as a plain script in a bare context.
// Run from anywhere: node infrastructure/cloudfront/www-redirect.test.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const source = readFileSync(fileURLToPath(new URL('./www-redirect.js', import.meta.url)), 'utf8');
const sandbox = {};
runInNewContext(`${source}\nthis.handler = handler;`, sandbox);
const { handler } = sandbox;

const makeEvent = (host, uri, querystring = {}) => ({
  request: {
    method: 'GET',
    uri,
    querystring,
    headers: { host: { value: host } },
  },
});

const cases = [
  ['www root redirects to the apex root', () => {
    const result = handler(makeEvent('www.cadendengel.com', '/'));
    assert.strictEqual(result.statusCode, 301);
    assert.strictEqual(result.statusDescription, 'Moved Permanently');
    assert.strictEqual(result.headers.location.value, 'https://cadendengel.com/');
  }],
  ['www keeps the path and query', () => {
    const result = handler(makeEvent('www.cadendengel.com', '/x', { a: { value: '1' } }));
    assert.strictEqual(result.statusCode, 301);
    assert.strictEqual(result.headers.location.value, 'https://cadendengel.com/x?a=1');
  }],
  ['www keeps a multi-value query', () => {
    const result = handler(
      makeEvent('www.cadendengel.com', '/x', {
        a: { value: '1' },
        b: { value: '2', multiValue: [{ value: '2' }, { value: '3' }] },
      }),
    );
    assert.strictEqual(result.statusCode, 301);
    assert.strictEqual(result.headers.location.value, 'https://cadendengel.com/x?a=1&b=2&b=3');
  }],
  ['an uppercase WWW host redirects', () => {
    const result = handler(makeEvent('WWW.CadenDengel.com', '/about'));
    assert.strictEqual(result.statusCode, 301);
    assert.strictEqual(result.headers.location.value, 'https://cadendengel.com/about');
  }],
  ['the apex passes through untouched', () => {
    const event = makeEvent('cadendengel.com', '/x', { a: { value: '1' } });
    const result = handler(event);
    assert.strictEqual(result, event.request);
    assert.strictEqual(result.statusCode, undefined);
  }],
  ['the cloudfront.net name passes through untouched', () => {
    const event = makeEvent('d123.cloudfront.net', '/');
    const result = handler(event);
    assert.strictEqual(result, event.request);
    assert.strictEqual(result.statusCode, undefined);
  }],
];

let failed = 0;
for (const [name, run] of cases) {
  try {
    run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n${error.message}`);
  }
}
if (failed) {
  console.error(`${failed} of ${cases.length} cases failed`);
  process.exit(1);
}
console.log(`${cases.length} cases passed`);
