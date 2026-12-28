// Runs check.mjs with ad-block lists against copies of client/dist on a stub server on 127.0.0.1.
// The tests name the stylesheet themselves, so the names the build gives its files do not matter.
import assert from 'node:assert/strict';
import { mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  adBlockLoads, allLoads, assertLoads, assertOnlyReads, bothPasses, check, copy, cssName, fallbackList, good,
  normalLoads, root, startStub,
} from '../testing/site.mjs';

const blockedName = 'index-AD-K5pe4.css';
const harmlessName = 'index-0a1b2c3d.css';
const blockedLine = /with an ad blocker: .*stylesheet \S+\/assets\/index-AD-K5pe4\.css is blocked by \/index-ad-\$stylesheet/;

function withStylesheetNamed(name) {
  const dir = copy('index.html', (html) => html.replaceAll(cssName, `assets/${name}`));
  renameSync(join(dir, cssName), join(dir, 'assets', name));
  return dir;
}

function listOf(...rules) {
  const file = join(mkdtempSync(join(root, 'list-')), 'list.txt');
  writeFileSync(file, `[Adblock Plus 2.0]\n${rules.join('\n')}\n`);
  return file;
}

// The loads without the lists are good, those with them fail with message.
function assertOnlyAdBlockFails(result, url, message) {
  assert.equal(result.code, 1, result.output);
  assertLoads(result.ok, 'OK', url, normalLoads(allLoads), result.output);
  assertLoads(result.fail, 'FAIL', url, adBlockLoads(allLoads), result.output);
  for (const line of result.fail) assert.match(line, message);
}

function assertAllGood(result, url) {
  assert.equal(result.code, 0, result.output);
  assertLoads(result.ok, 'OK', url, bothPasses(allLoads), result.output);
  assert.equal(result.fail.length, 0, result.output);
}

test('a stylesheet the lists block fails, but only with an ad blocker', async (t) => {
  const dir = withStylesheetNamed(blockedName);
  const stub = await startStub(t, dir, undefined, dir);
  const result = await check(['--dist', dir, '--lists', fallbackList, stub.url]);
  assertOnlyAdBlockFails(result, stub.url, blockedLine);
  assert.equal(stub.count(`/assets/${blockedName}`), 4);
  assert.equal(result.screenshots.filter((name) => name.endsWith('-adblock.png')).length, 4);
  assertOnlyReads(stub);
});

test('a stylesheet with a harmless name passes without and with an ad blocker, and no visit is counted', async (t) => {
  const dir = withStylesheetNamed(harmlessName);
  const stub = await startStub(t, dir, undefined, dir);
  const result = await check(['--dist', dir, '--lists', fallbackList, stub.url]);
  assertAllGood(result, stub.url);
  assertOnlyReads(stub);
});

test('content the lists hide fails and names the rule, also under a content security policy', async (t) => {
  const dir = copy('index.html', (html) => html.replace('<head>',
    `<head><meta http-equiv="Content-Security-Policy" content="style-src 'self'">`));
  const stub = await startStub(t, dir);
  // The browser does not know the first selector, which must not switch the second one off.
  const lists = listOf('##.project-card:no-such-thing', '##.project-card');
  const result = await check(['--dist', dir, '--lists', lists, stub.url]);
  assertOnlyAdBlockFails(result, stub.url, /with an ad blocker: ##\.project-card hides \d+ of the page's sections, cards/);
});

test('a hiding rule with an exception, or for nothing on the page, passes', async (t) => {
  const stub = await startStub(t, good);
  const lists = listOf('##.project-card', '#@#.project-card', '##.sponsored-ad');
  assertAllGood(await check(['--dist', good, '--lists', lists, stub.url]), stub.url);
});

// A list server whose answer to each list is chosen by the test, for LIVE_CHECK_LISTS_BASE.
const failing = { status: 500, type: 'text/plain', body: 'Broken' };
const listServer = (t, answers) => startStub(t, root, (path) => answers[path]);

test('lists that cannot be downloaded are a warning, and the short list is used', async (t) => {
  const listStub = await listServer(t, { '/easylist.txt': failing, '/easyprivacy.txt': failing });
  const env = { LIVE_CHECK_LISTS_BASE: listStub.url };
  const fine = withStylesheetNamed(harmlessName);
  const fineStub = await startStub(t, fine, undefined, fine);
  const passed = await check(['--dist', fine, fineStub.url], env);
  assertAllGood(passed, fineStub.url);
  assert.equal(passed.warnings.length, 2, passed.output);
  for (const name of ['easylist.txt', 'easyprivacy.txt']) {
    assert.ok(passed.warnings.some((line) => line.startsWith('Warning: ') && line.includes(name)), passed.output);
    assert.equal(listStub.count(`/${name}`), 3);
  }

  const bad = withStylesheetNamed(blockedName);
  const badStub = await startStub(t, bad, undefined, bad);
  const failed = await check(['--dist', bad, badStub.url], { ...env, GITHUB_ACTIONS: 'true' });
  assertOnlyAdBlockFails(failed, badStub.url, blockedLine);
  assert.equal(failed.warnings.length, 2, failed.output);
  for (const line of failed.warnings) assert.match(line, /^::warning::/);
});

test('a downloaded list is used, also when the other one is not a list', async (t) => {
  const listStub = await listServer(t, {
    '/easylist.txt': { type: 'text/html', body: '<!doctype html><title>Not a list</title>' },
    '/easyprivacy.txt': { type: 'text/plain', body: '[Adblock Plus 1.1]\n##.project-card\n' },
  });
  const stub = await startStub(t, good);
  const result = await check(['--dist', good, stub.url], { LIVE_CHECK_LISTS_BASE: listStub.url });
  assertOnlyAdBlockFails(result, stub.url, /##\.project-card hides/);
  assert.equal(result.warnings.length, 1, result.output);
  assert.match(result.warnings[0], /easylist\.txt/);
  assert.equal(listStub.count('/easyprivacy.txt'), 1);
});

test('a list file that is not there is wrong use', async () => {
  const result = await check(['--dist', good, '--lists', join(root, 'none.txt'), 'http://127.0.0.1:9/']);
  assert.equal(result.code, 2, result.output);
  assert.match(result.stderr, /^Usage: /m);
});
