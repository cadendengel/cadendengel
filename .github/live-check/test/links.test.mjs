// Runs check.mjs with its link check on copies of client/dist. In the copies every outside address leads to a
// second stub server, so no request leaves 127.0.0.1. Run `npm run build` in client first.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  allLoads, assertLoads, assertOnlyReads, bothPasses, check as runCheck, copy, edit, fallbackList, good, startStub,
} from '../testing/site.mjs';

// Every page is also opened with an ad blocker. With --lists no list is downloaded, so there is no warning for one.
const check = (args, env) => runCheck(['--lists', fallbackList, ...args], env);

const resume = '/img/Caden_Dengel_Resume.pdf';
const linkedIn = '/linkedin.com/in/cadendengel';
const demo = '/meal-prep-pantry.vercel.app/';
const mleRepo = '/github.com/A-J21/Healthcare-Security-Analysis-MLE-Extension';
// Every outside address of the page and its pop-ups, as a path on the outside stub.
const outsidePaths = [
  linkedIn,
  demo,
  mleRepo,
  '/fibersync-fd2e2.web.app/',
  '/github.com/CSC121-TXST/CS4398-Grp3-Visionary',
  '/github.com/cadendengel',
  '/github.com/cadendengel/CaughtOnDash',
  '/github.com/cadendengel/FiberSync/',
  '/github.com/cadendengel/cadendengel',
  '/github.com/cadendengel/meal-prep-pantry/',
].sort();

const scriptName = () => {
  const scripts = readdirSync(join(good, 'assets')).filter((name) => name.endsWith('.js'));
  assert.equal(scripts.length, 1);
  return `assets/${scripts[0]}`;
};

// A second server for the outside world, on a port of its own: a refusal counts as one only from another site.
// answer works as in startStub; every other address is good.
async function startOutside(t, answer = () => undefined) {
  return startStub(t, good, (path, count) => answer(path, count) ?? { type: 'text/html', body: '<!doctype html><title>Fine</title>' });
}

// Only the page's own links are changed: React has https:// addresses of its own in the same file.
function siteWithLinksTo(outside) {
  const dir = copy(scriptName(), (script) => script.replace(/(href|demoLink|repoLink):(["'`])https:\/\//g, `$1:$2${outside.url}`));
  assert.doesNotMatch(readFileSync(join(dir, scriptName()), 'utf8'), /(href|demoLink|repoLink):\s*["'`]https:/);
  return dir;
}

// Checks one copy of the site. outside and site answer requests as in startStub, change edits the copy and
// goodLoads are the loads that stay good.
async function checkLinks(t, { outside, site, change = () => {}, env, goodLoads = bothPasses(allLoads) } = {}) {
  const outsideStub = await startOutside(t, outside);
  const dir = siteWithLinksTo(outsideStub);
  change(dir);
  const siteStub = await startStub(t, dir, site);
  const result = await check(['--dist', good, siteStub.url], { LIVE_CHECK_LINKS: 'on', ...env });
  assertLoads(result.ok, 'OK', siteStub.url, goodLoads, result.output);
  assertOnlyReads(siteStub);
  assert.equal(result.summary.length, 1, result.output);
  assert.equal(result.last, result.summary[0]);
  return { result, outside: outsideStub, site: siteStub };
}

const asked = ({ log }) => log.map(({ path }) => path).sort();
const outsideUrl = (outside, path) => outside.url + path.slice(1);

function assertOneFailure(result, ...parts) {
  assert.equal(result.code, 1, result.output);
  assert.equal(result.fail.length, 1, result.output);
  for (const part of parts) assert.ok(result.fail[0].includes(part), `no ${part} in ${result.fail[0]}`);
}

test('good links pass, and each address is asked once for all URLs together', async (t) => {
  const outside = await startOutside(t);
  const dir = siteWithLinksTo(outside);
  const sites = [await startStub(t, dir), await startStub(t, dir)];
  const result = await check(['--dist', good, ...sites.map(({ url }) => url)], { LIVE_CHECK_LINKS: 'on' });
  assert.equal(result.code, 0, result.output);
  assert.deepEqual([result.fail, result.warnings], [[], []], result.output);
  assert.deepEqual(asked(outside), outsidePaths);
  for (const site of sites) {
    // One resume per host, and one page more than the eight loads.
    assert.equal(site.count(resume), 1);
    assert.equal(site.count('/index.html'), 9);
    assertOnlyReads(site);
  }
});

test('a dead link in a pop-up fails with its address and status', async (t) => {
  const { result, outside } = await checkLinks(t, {
    outside: (path) => (path === demo ? { status: 404, type: 'text/html', body: 'Gone' } : undefined),
  });
  assertOneFailure(result, `${outsideUrl(outside, demo)}: answered 404`);
});

test('another site that refuses automated visitors is only a warning', async (t) => {
  const statuses = { [linkedIn]: 999, [mleRepo]: 429 };
  for (const [env, start] of [[{}, 'Warning: '], [{ GITHUB_ACTIONS: 'true', ATTEMPTS: '2' }, '::warning::']]) {
    const { result, outside } = await checkLinks(t, {
      outside: (path) => (statuses[path] ? { status: statuses[path], type: 'text/plain', body: 'No' } : undefined),
      env,
    });
    assert.equal(result.code, 0, result.output);
    assert.equal(result.fail.length, 0, result.output);
    assert.equal(result.warnings.length, 2, result.output);
    for (const [path, status] of Object.entries(statuses)) {
      const line = `${start}${outsideUrl(outside, path)}: answered ${status} `;
      assert.ok(result.warnings.some((warning) => warning.startsWith(line)), `no ${line}\n${result.output}`);
    }
    // A refusal is settled, so the second try does not ask again.
    assert.deepEqual(asked(outside), outsidePaths);
  }
});

for (const [name, answer, message] of [
  ['served as a web page', { type: 'text/html', body: '%PDF-1.7' }, 'was served as text/html'],
  ['refused by the site itself', { status: 403, type: 'application/pdf', body: '%PDF-1.7' }, 'answered 403'],
  ['that is not a PDF inside', { type: 'application/pdf', body: '<!doctype html>' }, 'is not a PDF'],
]) {
  test(`a resume ${name} fails`, async (t) => {
    const { result } = await checkLinks(t, { site: (path) => (path === resume ? answer : undefined) });
    assertOneFailure(result, 'Caden_Dengel_Resume.pdf', message);
    assert.equal(result.warnings.length, 0, result.output);
  });
}

test('an in-page link without its target fails', async (t) => {
  const { result, site } = await checkLinks(t, {
    change: (dir) => edit(dir, scriptName(), (script) => script.replace(/\bid:(["'`])contact\1/, 'id:$1gone$1')),
    // The content check needs the contact section too, so every load fails beside the link.
    goodLoads: [],
  });
  assert.equal(result.code, 1, result.output);
  const [linkLines, loadLines] = [true, false].map((links) =>
    result.fail.filter((line) => line.startsWith('FAIL links on ') === links));
  assertLoads(loadLines, 'FAIL', site.url, bothPasses(allLoads), result.output);
  assert.equal(linkLines.length, 1, result.output);
  assert.ok(linkLines[0].includes('#contact'), linkLines[0]);
  assert.doesNotMatch(linkLines[0], /#project-/);
});

test('a project link that opens no pop-up fails, and the other pop-ups are still read', async (t) => {
  const { result, outside } = await checkLinks(t, {
    change: (dir) => edit(dir, 'index.html', (html) => html.replace('<div id="root">', '<a href="#project-gone">Gone</a>$&')),
  });
  assertOneFailure(result, 'the link #project-gone opens no pop-up with a title');
  assert.deepEqual(asked(outside), outsidePaths);
});

test('a link that gives no answer fails', async (t) => {
  const { result, outside } = await checkLinks(t, {
    outside: (path) => ({ [demo]: { drop: true }, [mleRepo]: { hang: true } })[path],
  });
  assert.equal(result.code, 1, result.output);
  assert.equal(result.fail.length, 2, result.output);
  assert.ok(result.fail.some((line) => line.startsWith(`FAIL ${outsideUrl(outside, demo)}: gave no answer (`)), result.output);
  assert.ok(result.fail.some((line) => line.startsWith(`FAIL ${outsideUrl(outside, mleRepo)}: gave no answer in 20 s`)), result.output);
});

test('only the link that failed is asked again', async (t) => {
  const { result, outside, site } = await checkLinks(t, {
    outside: (path, count) => (path === demo && count === 1 ? { status: 503, type: 'text/plain', body: 'Later' } : undefined),
    env: { ATTEMPTS: '2' },
  });
  assert.equal(result.code, 0, result.output);
  assert.equal(result.fail.length, 0, result.output);
  assert.deepEqual(asked(outside), [...outsidePaths, demo].sort());
  assert.equal(site.count(resume), 1);
  assert.equal(site.count('/index.html'), 9);
});

test('LIVE_CHECK_LINKS=off asks no link', async (t) => {
  const { result, outside, site } = await checkLinks(t, { env: { LIVE_CHECK_LINKS: 'off' } });
  assert.equal(result.code, 0, result.output);
  assert.deepEqual(outside.log, []);
  assert.equal(site.count(resume), 0);
  assert.equal(site.count('/index.html'), 8);
});
