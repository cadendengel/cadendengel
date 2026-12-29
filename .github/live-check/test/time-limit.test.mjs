// Runs check.mjs with a time limit for the whole run, against a stub server on 127.0.0.1.
// Run `npm run build` in client first.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allLoads, assertLoads, bothPasses, check as runCheck, copy, cssName, fallbackList, good, startStub,
} from '../testing/site.mjs';

const check = (args, env) => runCheck(['--lists', fallbackList, ...args], env);

test('a stylesheet that never answers ends at the time limit with a reason and a screenshot', async (t) => {
  const stub = await startStub(t, good, (path) => (path === `/${cssName}` ? { hang: true } : undefined));
  const result = await check(['--dist', good, stub.url], {
    ATTEMPTS: '5', LIVE_CHECK_TIME_LIMIT: '5', LIVE_CHECK_LINKS: 'on', GITHUB_ACTIONS: 'true',
  });
  assert.equal(result.code, 1, result.output);
  assert.equal(stub.count('/index.html'), 1, result.output);
  assert.match(result.last, /^Live check failed: 9 of 9 checks and 1 of 1 link checks are wrong, gave up after the time limit of 5 s: /);
  assert.ok(result.last.includes(`${stub.url} light 390 px: `), result.last);
  assert.ok(result.last.includes(`${stub.url}${cssName}`), result.last);
  assert.ok(result.last.length <= 400, result.last);
  assert.deepEqual(result.errors, [`::error::${result.last}`]);

  const [opened, ...others] = result.fail;
  assert.ok(opened.startsWith(`FAIL ${stub.url} light 390 px: `), opened);
  assert.doesNotMatch(opened, /was not checked/);
  // The other seven loads and the links of the page.
  assert.equal(others.length, 8, result.output);
  for (const line of [...others, ...result.filesFail]) assert.match(line, /: was not checked: the time was up$/);
  assert.equal(result.filesFail.length, 1, result.output);

  assert.doesNotMatch(result.output, /No screenshot of/);
  assert.equal(result.screenshots.length, 1, result.output);
  assert.match(result.screenshots[0], /-light-390\.png$/);
});

test('a wait that would pass the time limit is not started', async (t) => {
  const stub = await startStub(t, copy(cssName, () => ''));
  const start = performance.now();
  const result = await check(['--dist', good, stub.url], { ATTEMPTS: '5', WAIT: '600', LIVE_CHECK_TIME_LIMIT: '60' });
  assert.ok(performance.now() - start < 60_000, 'the run took 60 s or more');
  assert.equal(result.code, 1, result.output);
  assert.doesNotMatch(result.output, /trying again/);
  assert.equal(stub.count('/index.html'), 8);
  assertLoads(result.fail, 'FAIL', stub.url, bothPasses(allLoads), result.output);
  // The problems of the first try are kept.
  for (const line of result.fail) assert.match(line, /\.hero-grid display is block, expected grid/);
  assert.match(result.last, /^Live check failed: 8 of 9 checks are wrong, gave up after the time limit of 60 s: /);
  assert.equal(result.screenshots.filter((name) => name.endsWith('.png')).length, 8, result.output);
});

test('a load that passes on a later try leaves no screenshot', async (t) => {
  const stub = await startStub(t, good, (path, count) =>
    path === `/${cssName}` && count === 1 ? { type: 'text/css', body: '' } : undefined);
  const result = await check(['--dist', good, stub.url], { ATTEMPTS: '3' });
  assert.equal(result.code, 0, result.output);
  // Without this line the test would also pass if no screenshot was ever taken.
  assert.match(result.output, /^Screenshot: /m);
  assert.deepEqual(result.screenshots, []);
});

test('a wrong time limit is wrong use', async () => {
  for (const limit of ['0', 'soon']) {
    const result = await check(['--dist', good, 'http://127.0.0.1:9/'], { LIVE_CHECK_TIME_LIMIT: limit });
    assert.equal(result.code, 2, `${limit}\n${result.output}`);
    assert.match(result.stderr, /LIVE_CHECK_TIME_LIMIT/);
    assert.match(result.stderr, /^Usage: /m);
  }
});
