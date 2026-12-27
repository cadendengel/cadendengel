// Runs check.mjs with both pages of the site, / and /projects.html, on a stub server on 127.0.0.1.
// Run `npm run build` in client first.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  allLoads, assertLoads, assertOnlyReads, bothPasses, check as runCheck, copy, fallbackList, good, root,
  siteWithLinksTo, startOutside, startStub,
} from '../testing/site.mjs';

// Every page is also opened with an ad blocker. With --lists no list is downloaded.
const check = (args, env) => runCheck(['--lists', fallbackList, ...args], env);

// The source file decides, not the built one: a client/ from before the page (a rollback) has nothing to test, but
// a build that lost the page must fail here.
const hasPage = existsSync(new URL('../../../client/projects.html', import.meta.url));
const pageTest = (name, run) => test(name, { skip: !hasPage && 'client/ has no projects.html' }, run);

const resume = '/img/Caden_Dengel_Resume.pdf';
const mleRepo = '/github.com/A-J21/Healthcare-Security-Analysis-MLE-Extension';
const projectsUrl = (stub) => `${stub.url}projects.html`;

// The homepage's URL is the start of the other one, so the space after it counts.
function assertPage(result, url, word) {
  const other = word === 'OK' ? 'fail' : 'ok';
  const lines = (list) => list.filter((line) => / (light|dark) /.test(line) && line.split(' ')[1] === url);
  assertLoads(lines(result[word.toLowerCase()]), word, url, bothPasses(allLoads), result.output);
  assert.deepEqual(lines(result[other]), [], result.output);
}

// Runs script in /projects.html only, once the first element for selector is there: both pages share their script
// file, so a change in that would be on the homepage too.
const onProjectsPage = (selector, script) => copy('projects.html', (html) => html.replace('</body>', `<script>
  new MutationObserver((changes, observer) => {
    const element = document.querySelector('${selector}');
    if (!element) return;
    observer.disconnect();
    ${script}
  }).observe(document.getElementById('root'), { childList: true, subtree: true });
</script></body>`));

async function assertOnlyProjectsPageFails(t, dir, message, answer) {
  const stub = await startStub(t, dir, answer);
  const result = await check(['--dist', good, stub.url, projectsUrl(stub)]);
  assert.equal(result.code, 1, result.output);
  assertPage(result, stub.url, 'OK');
  assertPage(result, projectsUrl(stub), 'FAIL');
  for (const line of result.fail) assert.match(line, message);
  assert.deepEqual(result.filesOk, [`OK ${stub.url} files`], result.output);
  assertOnlyReads(stub);
}

pageTest('both pages pass when they are good, and the files are compared once', async (t) => {
  const stub = await startStub(t, good);
  const result = await check(['--dist', good, stub.url, projectsUrl(stub)]);
  assert.equal(result.code, 0, result.output);
  assertPage(result, stub.url, 'OK');
  assertPage(result, projectsUrl(stub), 'OK');
  assert.deepEqual(result.filesOk, [`OK ${stub.url} files`], result.output);
  assert.deepEqual([result.fail, result.filesFail, result.warnings], [[], [], []], result.output);
  assertOnlyReads(stub);
});

pageTest('another card title on the projects page fails only that page', async (t) => {
  await assertOnlyProjectsPageFails(t, onProjectsPage('.project-title', "element.textContent = 'Another';"),
    /project card "Another" is not in the reference build/);
});

for (const [name, selector, message] of [
  ['link to the homepage', '.back-link', /a\[href="\/"\]:text-is\("Back to homepage"\) is not visible/],
  ['contact section', '#contact', /#contact is not visible/],
]) {
  pageTest(`a projects page without its ${name} fails`, async (t) => {
    await assertOnlyProjectsPageFails(t, onProjectsPage(selector, 'element.remove();'), message);
  });
}

pageTest('a projects page that answers 403 fails only that page', async (t) => {
  await assertOnlyProjectsPageFails(t, good, /the page answered 403/, (path) =>
    path === '/projects.html' ? { status: 403, type: 'application/xml', body: '<Error/>' } : undefined);
});

pageTest('the homepage served as the projects page fails by its title', async (t) => {
  await assertOnlyProjectsPageFails(t, good, /the page title is "Caden Dengel - [^"]*", expected "All Projects - Caden Dengel"/,
    (path) => (path === '/projects.html' ? { type: 'text/html', body: readFileSync(join(good, 'index.html')) } : undefined));
});

test('another title on the homepage fails', async (t) => {
  const stub = await startStub(t, copy('index.html', (html) => html.replace(/<title>.*<\/title>/, '<title>Another</title>')));
  const result = await check(['--dist', good, stub.url]);
  assert.equal(result.code, 1, result.output);
  assertPage(result, stub.url, 'FAIL');
  for (const line of result.fail) assert.match(line, /the page title is "Another", expected "Caden Dengel - /);
});

// The three addresses live-check.yml gives, with one stub for the apex and one for www.
pageTest('good links of both pages pass, and each address is asked once', async (t) => {
  const outside = await startOutside(t);
  const dir = siteWithLinksTo(outside);
  const apex = await startStub(t, dir);
  const www = await startStub(t, dir);
  const result = await check(['--dist', good, apex.url, www.url, projectsUrl(apex)], { LIVE_CHECK_LINKS: 'on' });
  assert.equal(result.code, 0, result.output);
  for (const url of [apex.url, www.url, projectsUrl(apex)]) assertPage(result, url, 'OK');
  assert.deepEqual(result.filesOk, [`OK ${apex.url} files`, `OK ${www.url} files`], result.output);
  const asked = outside.log.map(({ path }) => path);
  assert.ok(asked.includes(mleRepo), asked.join(' '));
  assert.equal(new Set(asked).size, asked.length, asked.join(' '));
  assert.equal(apex.count(resume), 1);
});

pageTest('a dead link on the projects page fails with its address', async (t) => {
  const outside = await startOutside(t, (path) =>
    path === mleRepo ? { status: 404, type: 'text/html', body: 'Gone' } : undefined);
  const stub = await startStub(t, siteWithLinksTo(outside));
  // Without the homepage, so the link can only be found on the projects page.
  const result = await check(['--dist', good, projectsUrl(stub)], { LIVE_CHECK_LINKS: 'on' });
  assert.equal(result.code, 1, result.output);
  assertPage(result, projectsUrl(stub), 'OK');
  assert.deepEqual(result.fail,
    [`FAIL ${outside.url}${mleRepo.slice(1)}: answered 404 (linked from ${projectsUrl(stub)})`], result.output);
});

test('a page the check does not know is wrong use', async () => {
  for (const path of ['other.html', 'index.html', 'projects.html/']) {
    const url = `http://127.0.0.1:9/${path}`;
    const result = await check(['--dist', good, 'http://127.0.0.1:9/', url]);
    assert.equal(result.code, 2, result.output);
    assert.ok(result.stderr.includes(`${url} `), result.stderr);
    assert.match(result.stderr, /^Usage: /m);
  }
});

test('a build from before the projects page is checked without it, with a warning', async (t) => {
  const old = mkdtempSync(join(root, 'old-'));
  cpSync(good, old, { recursive: true });
  rmSync(join(old, 'projects.html'), { force: true });
  const stub = await startStub(t, old, undefined, old);
  const result = await check(['--dist', old, stub.url, projectsUrl(stub)]);
  assert.equal(result.code, 0, result.output);
  assertPage(result, stub.url, 'OK');
  assert.deepEqual(result.warnings, [`Warning: ${projectsUrl(stub)} is not checked: the build has no /projects.html`]);
  assert.equal(stub.count('/projects.html'), 0);

  const alone = await check(['--dist', old, projectsUrl(stub)]);
  assert.equal(alone.code, 2, alone.output);
  assert.ok(alone.stderr.includes(projectsUrl(stub)), alone.stderr);
});
