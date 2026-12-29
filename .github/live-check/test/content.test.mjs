// Runs check.mjs against stub sites whose content, answers or files differ from client/dist.
// Run `npm run build` in client first.
import assert from 'node:assert/strict';
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  allLoads, assertFails, assertLoads, assertOnlyReads, check, copy, good, scriptName, startStub, withHtml,
} from '../testing/stub-site.mjs';

const withScript = (change) => copy(scriptName, change);
const json = (body, status = 200) => ({ status, type: 'application/json', body });
const isCounter = (path) => path.startsWith('/api/counter/');
const loadsCounter = '/api/counter/v1/cadendengel-portfolio/website-page-loads/';
const picture = '/img/Profile_Picture.jpg';
const resume = '/img/Caden_Dengel_Resume.pdf';
const still = '/img/software-factory-preview.jpg';
const clip = '/img/software-factory-preview.mp4';

test('a complete page passes, and every file is compared', async (t) => {
  const stub = await startStub(t, good, (path) =>
    isCounter(path) ? json(path === loadsCounter ? '{"value":534}' : '{"value":501}') : undefined);
  const result = await check(['--dist', good, stub.url]);
  assert.equal(result.code, 0, result.output);
  assertLoads(result.ok, 'OK', stub.url, allLoads, result.output);
  assert.deepEqual(result.filesOk, [`OK ${stub.url} files`]);
  assert.doesNotMatch(result.output, /FAIL/);
  assertOnlyReads(stub);

  const files = readdirSync(good, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  assert.equal(stub.fileLog.length, files.length);
  assert.deepEqual(stub.fileLog.filter(({ method, cacheControl }) => method !== 'GET' || cacheControl !== 'no-cache'), []);
  assert.ok(stub.fileLog.some(({ path }) => path === resume));
});

test('a missing project card fails by its title', async (t) => {
  const dir = withScript((script) => script.replace(/title:([`"'])Haystack\1/, 'title:$1Another$1'));
  await assertFails(t, dir, allLoads, /project card "Haystack" is missing/);
});

test('a missing section heading fails by its text', async (t) => {
  await assertFails(t, withScript((script) => script.replace('How I Work', 'Another')), allLoads,
    /heading "How I Work" is missing/);
});

test('a hidden section fails', async (t) => {
  await assertFails(t, withHtml('<style>#skills{display:none}</style>'), allLoads, /#skills is not visible/);
});

test('a broken picture fails, although the page hides it', async (t) => {
  await assertFails(t, good, allLoads, new RegExp(`picture ${picture} is broken`), (path) =>
    path === picture ? { status: 404, type: 'text/plain', body: 'Not Found' } : undefined);
});

test('a picture whose answer is not a picture fails', async (t) => {
  await assertFails(t, good, allLoads, new RegExp(`picture ${picture} is broken`), (path) =>
    path === picture ? { type: 'image/jpeg', body: 'not a picture' } : undefined);
});

test('a broken still image of a clip fails', async (t) => {
  await assertFails(t, good, allLoads, new RegExp(`still ${still} is broken`), (path) =>
    path === still ? { type: 'image/jpeg', body: 'not a picture' } : undefined);
});

test('a clip that is not there fails', async (t) => {
  await assertFails(t, good, allLoads, new RegExp(`clip ${clip} is broken.*request \\S+${clip} answered 404`), (path) =>
    path === clip ? { status: 404, type: 'text/plain', body: 'Not Found' } : undefined);
});

test('a clip whose answer is not a video fails', async (t) => {
  await assertFails(t, good, allLoads, new RegExp(`clip ${clip} is broken`), (path) =>
    path === clip ? { type: 'video/mp4', body: 'not a video' } : undefined);
});

test('a clip missing from the build and the site fails', async (t) => {
  const dir = copy(clip.slice(1), () => 'removed below');
  rmSync(join(dir, clip));
  const stub = await startStub(t, dir, undefined, dir);
  const result = await check(['--dist', dir, stub.url]);
  assert.equal(result.code, 1, result.output);
  assertLoads(result.fail, 'FAIL', stub.url, allLoads, result.output);
  for (const line of result.fail) assert.match(line, new RegExp(`clip ${clip} is broken`));
  assert.deepEqual(result.filesOk, [`OK ${stub.url} files`], result.output);
});

// The page asks for the clip first and the check second, so only the first load waits the 15 seconds.
test('a clip that never answers fails by its address', async (t) => {
  const result = await assertFails(t, good, ['light 390'], new RegExp(`clip ${clip} did not load in 15 s`),
    (path, count) => (path === clip && count <= 2 ? { hang: true } : undefined));
  assert.deepEqual(result.output.match(/clip "?\/img\/[^\s"]+/g), [`clip ${clip}`], result.output);
  assert.doesNotMatch(result.output, /measuring the page took over/);
});

test('a page without clips passes', async (t) => {
  const dir = withScript((script) => script.replace(/\bclip:(?=[`"']\/img\/)/g, 'noClip:'));
  const stub = await startStub(t, dir, undefined, dir);
  const result = await check(['--dist', dir, stub.url]);
  assert.equal(result.code, 0, result.output);
  assertLoads(result.ok, 'OK', stub.url, allLoads, result.output);
  assert.deepEqual(stub.log.filter(({ path }) => path.endsWith('.mp4')), []);
});

// Thrown later: thrown at once, it would stop the page's entry file, which imports this script, before it renders.
test('an uncaught error in the script fails with its message', async (t) => {
  const broken = ";setTimeout(() => { throw new Error('stub script broke'); });";
  await assertFails(t, withScript((script) => `${script}\n${broken}`), allLoads,
    /uncaught page error: stub script broke/);
});

test('an error in the console fails with its message', async (t) => {
  await assertFails(t, withHtml("<script>console.error('stub console message')</script>"), allLoads,
    /console error: stub console message/);
});

test('a failed request fails with its address and status, and is named once', async (t) => {
  const result = await assertFails(t, good, allLoads, /request \S+\/font-loader\.js answered 500/, (path) =>
    path === '/font-loader.js' ? { status: 500, type: 'text/plain', body: 'broken' } : undefined);
  assert.doesNotMatch(result.output, /Failed to load resource/);
});

for (const [name, answer] of [
  ['answered 500', json('{}', 500)],
  ['answered {}', json('{}')],
]) {
  test(`a counter ${name} fails`, async (t) => {
    const result = await assertFails(t, good, allLoads, /the visit counter shows no number: it is titled "Portfolio Snapshot"/,
      (path) => (isCounter(path) ? answer : undefined));
    assert.doesNotMatch(result.output, /Failed to load resource/);
  });
}

// Only one request hangs, so the 15 seconds are waited once.
test('a counter that never answers fails only that load', async (t) => {
  await assertFails(t, good, ['light 390'], /the visit counter shows no number: .*"Loading\.\.\." after 15 s/,
    (path, count) => (path === loadsCounter && count === 1 ? { hang: true } : undefined));
});

// Runs the check against a site that serves dir, to the browser and to the file comparison.
async function checkSiteOf(t, dir) {
  const stub = await startStub(t, dir, undefined, dir);
  const result = await check(['--dist', good, stub.url]);
  assertLoads(result.ok, 'OK', stub.url, allLoads, result.output);
  return { stub, result };
}

function assertOneFileFails(result, difference) {
  assert.equal(result.code, 1, result.output);
  assert.equal(result.filesFail.length, 1, result.output);
  assert.match(result.filesFail[0],
    new RegExp(`the site does not serve the deployed version: ${difference} \\(1 of \\d+ files differ\\)`));
}

test('an older page fails as not the deployed version', async (t) => {
  const { result } = await checkSiteOf(t, copy('index.html', (html) => html.replace('</body>', '<!-- older --></body>')));
  assertOneFileFails(result, '/index.html differs');
});

test('a resume with other bytes that is a PDF passes', async (t) => {
  const { stub, result } = await checkSiteOf(t, copy(resume.slice(1), () => '%PDF-1.7 another print'));
  assert.equal(result.code, 0, result.output);
  assert.deepEqual(result.filesOk, [`OK ${stub.url} files`]);
});

test('a resume that is not a PDF fails', async (t) => {
  const { result } = await checkSiteOf(t, copy(resume.slice(1), () => '<!doctype html><title>Not the resume</title>'));
  assertOneFileFails(result, `${resume} is not a PDF`);
});

test('a resume that answers 404 fails', async (t) => {
  const dir = copy(resume.slice(1), () => '%PDF-1.7 removed below');
  rmSync(join(dir, resume));
  const { result } = await checkSiteOf(t, dir);
  assertOneFileFails(result, `${resume} answered 404`);
});
