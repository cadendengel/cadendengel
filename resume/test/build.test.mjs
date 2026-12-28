// Runs build.mjs as a person would, on changed copies of the page in temporary folders. The resume's text is
// compared with assert.ok and a neutral message, never assert.equal: a failed test must not print it in the CI log.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const pathOf = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const pageSource = await readFile(pathOf('page.html'), 'utf8');
const goodStats = { schema: 3, best_week_merged_prs: 637, tests_on_main: 1959 };
const oldPdf = Buffer.from('the old PDF\r\n\0');

const longParagraph = `<p style="margin:0">${'more words '.repeat(1500)}</p>`;
const testsMark = /<span data-stat="tests_on_main">([^<]*)<\/span>/;

// Changes the page's source and makes sure that something really changed.
function change(source, from, to) {
  const changed = source.replace(from, to);
  assert.ok(changed !== source, `the page has nothing that matches ${from}`);
  return changed;
}
const insertAtEndOfBox = (html) => change(pageSource, /<\/div>\s*<\/body>/, (end) => `${html}${end}`);

// A folder of its own, with a space in its path, that is removed after the test.
async function makeFolder(t) {
  const folder = await mkdtemp(join(tmpdir(), 'resume test '));
  t.after(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }));
  await mkdir(join(folder, 'out'));
  return folder;
}

const run = (args, { cwd = tmpdir(), channel } = {}) => new Promise((done) => {
  const env = { ...process.env, ...(channel && { RESUME_CHANNEL: channel }) };
  execFile(process.execPath, [pathOf('build.mjs'), ...args], { cwd, env, timeout: 90_000 }, (error, stdout, stderr) => {
    done({ code: error ? error.code : 0, stdout, stderr });
  });
});

// Writes the inputs to a folder of their own and runs the command on them. stats is an object, a text to write as it
// is, or null for no file; page is the source of a changed page, printed from a copy beside the font.
async function build(t, { stats = goodStats, page, font = true, channel } = {}) {
  const folder = await makeFolder(t);
  const out = join(folder, 'out', 'resume.pdf');
  await writeFile(out, oldPdf);
  const statsFile = join(folder, 'stats.json');
  if (stats !== null) await writeFile(statsFile, typeof stats === 'string' ? stats : JSON.stringify(stats));
  const args = ['--stats', statsFile, '--out', out];
  if (page !== undefined) {
    await writeFile(join(folder, 'page.html'), page);
    if (font) await copyFile(pathOf('inter.woff2'), join(folder, 'inter.woff2'));
    args.push('--page', join(folder, 'page.html'));
  }
  const result = await run(args, { channel });
  return { ...result, out, bytes: await readFile(out), files: await readdir(join(folder, 'out')) };
}

function assertPrinted({ code, stderr, files }) {
  assert.equal(code, 0, stderr);
  assert.deepEqual(files, ['resume.pdf']);
}

function assertRefused({ code, stdout, stderr, bytes, files }, reason) {
  assert.equal(code, 1, stderr);
  assert.equal(stdout, '');
  assert.match(stderr, /^[^\r\n]+\r?\n$/, 'the reason is not one line');
  assert.match(stderr, reason);
  assert.ok(bytes.equals(oldPdf), 'the old PDF changed');
  assert.deepEqual(files, ['resume.pdf'], 'a temporary file is left');
}

async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  const pdf = await task.promise;
  const page = await pdf.getPage(1);
  const { items } = await page.getTextContent();
  const annotations = await page.getAnnotations();
  const read = {
    pages: pdf.numPages,
    size: page.view,
    text: items.map(({ str }) => str).join(' '),
    links: annotations.filter(({ subtype }) => subtype === 'Link').map((link) => link.unsafeUrl || link.url),
  };
  await task.destroy();
  return read;
}

// Spaces and bullets are left out, because a PDF has them in other places than the page's source.
const squeeze = (text) => text.replace(/[\s•]/g, '');
const textOf = (source) => squeeze(source
  .replace(/^[\s\S]*<body>/, '')
  .replace(/<[^>]*>/g, '')
  .replaceAll('&amp;', '&'));

test('prints one page with selectable text and working links', async (t) => {
  const result = await build(t);
  assertPrinted(result);
  assert.ok(result.stdout.includes(result.out), 'the output path is not printed');
  assert.match(result.stdout, /best_week_merged_prs 600\+, tests_on_main 1,900\+/);

  const pdf = await readPdf(result.bytes);
  assert.equal(pdf.pages, 1);
  assert.deepEqual(pdf.size, [0, 0, 612, 792]);
  for (const part of ['Caden Dengel', 'SKILLS', 'EXPERIENCE', 'EDUCATION', 'RESEARCH', 'PROJECTS']) {
    assert.ok(squeeze(pdf.text).includes(squeeze(part)), `the PDF's text has no "${part}"`);
  }
  const withoutSlash = (links) => links.map((link) => link.replace(/\/$/, '')).sort();
  const hrefs = [...pageSource.matchAll(/<a href="([^"]+)"/g)].map(([, href]) => href.replaceAll('&amp;', '&'));
  assert.equal(hrefs.length, 6);
  assert.deepEqual(withoutSlash(pdf.links), withoutSlash(hrefs));
});

for (const [bestWeek, tests, shownBestWeek, shownTests] of [
  [637, 1959, '600+', '1,900+'],
  [600, 4289, '600+', '4,200+'],
  [1100, 100, '1,100+', '100+'],
]) {
  test(`${bestWeek} and ${tests} are rounded down to ${shownBestWeek} and ${shownTests}`, async (t) => {
    const result = await build(t, { stats: { schema: 3, best_week_merged_prs: bestWeek, tests_on_main: tests } });
    assertPrinted(result);
    const filled = change(pageSource, /(data-stat="best_week_merged_prs">)[^<]*/, '$1(best week)')
      .replace(/(data-stat="tests_on_main">)[^<]*/, '$1(tests)');
    const expected = textOf(filled).replace('(bestweek)', shownBestWeek).replace('(tests)', shownTests);
    const { text } = await readPdf(result.bytes);
    assert.ok(squeeze(text) === expected, 'the text of the PDF is not that of the page with the two numbers');
  });
}

for (const [what, stats, reason] of [
  ['a missing file', null, /cannot be read/],
  ['text that is not JSON', '{"schema": 3,', /is not JSON/],
  ['JSON null', 'null', /schema .* is not 3/],
  ['schema 2', { ...goodStats, schema: 2 }, /schema .* is not 3/],
  ['a missing field', { ...goodStats, tests_on_main: undefined }, /tests_on_main .* whole number/],
  ['a number sent as text', { ...goodStats, best_week_merged_prs: '637' }, /best_week_merged_prs .* whole number/],
  ['12.5', { ...goodStats, best_week_merged_prs: 12.5 }, /best_week_merged_prs .* whole number/],
  ['250.5', { ...goodStats, tests_on_main: 250.5 }, /tests_on_main .* whole number/],
  ['99', { ...goodStats, tests_on_main: 99 }, /tests_on_main .* at least 100/],
]) {
  test(`stats: ${what} keeps the old PDF`, async (t) => {
    assertRefused(await build(t, { stats }), reason);
  });
}

test('mark: a data-stat with another name keeps the old PDF', async (t) => {
  const page = insertAtEndOfBox('<span data-stat="projects_total"></span>');
  assertRefused(await build(t, { page }), /unknown mark.*projects_total/);
});

test('mark: a page without tests_on_main keeps the old PDF', async (t) => {
  assertRefused(await build(t, { page: change(pageSource, testsMark, '$1') }), /no mark.*tests_on_main/);
});

const growingBox = (source) => change(change(source, 'height:1056px', 'min-height:1056px'), ';overflow:hidden', '');
for (const [what, page] of [
  ['text that is cut off', insertAtEndOfBox(longParagraph)],
  ['a box that grows onto a second page', growingBox(insertAtEndOfBox(longParagraph))],
  ['something after the box, on a second page', change(pageSource, '</body>', '<p>more</p></body>')],
  ['a line that runs off the right edge', insertAtEndOfBox('<div style="width:900px;height:1px"></div>')],
]) {
  test(`fit: ${what} keeps the old PDF`, async (t) => {
    assertRefused(await build(t, { page }), /does not fit one page/);
  });
}

test('font: the page and the command name no Google address', async () => {
  for (const name of ['page.html', 'build.mjs']) {
    assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(await readFile(pathOf(name), 'utf8')), `${name} names one`);
  }
});

test('font: a missing font file keeps the old PDF', async (t) => {
  assertRefused(await build(t, { page: pageSource, font: false }), /Inter/);
});

test('font: a page without the font rule keeps the old PDF', async (t) => {
  assertRefused(await build(t, { page: change(pageSource, /<style>@font-face.*<\/style>/, '') }), /Inter/);
});

test('font: the PDF is made with web requests blocked', async (t) => {
  let requests = 0;
  const server = createServer((_, res) => {
    requests += 1;
    res.end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const address = `http://127.0.0.1:${server.address().port}/style.css`;
  const page = change(pageSource, '</head>', `<link rel="stylesheet" href="${address}"></head>`);
  assertPrinted(await build(t, { page }));
  assert.equal(requests, 0);
});

test('a browser that does not start keeps the old PDF', async (t) => {
  assertRefused(await build(t, { channel: 'no-such-browser' }), /no-such-browser.*did not start/);
});

test('an output folder that does not exist is not made', async (t) => {
  const folder = await makeFolder(t);
  await writeFile(join(folder, 'stats.json'), JSON.stringify(goodStats));
  const { code, stderr } = await run(['--stats', 'stats.json', '--out', 'none/resume.pdf'], { cwd: folder });
  assert.equal(code, 1);
  assert.match(stderr, /^[^\r\n]*cannot be written[^\r\n]*\r?\n$/);
  assert.deepEqual((await readdir(folder)).sort(), ['out', 'stats.json']);
});

test('an output that cannot be replaced leaves no temporary file', async (t) => {
  const folder = await makeFolder(t);
  await writeFile(join(folder, 'stats.json'), JSON.stringify(goodStats));
  await mkdir(join(folder, 'out', 'resume.pdf'));
  const { code, stderr } = await run(['--stats', 'stats.json', '--out', 'out/resume.pdf'], { cwd: folder });
  assert.equal(code, 1);
  assert.match(stderr, /^[^\r\n]*cannot be written[^\r\n]*\r?\n$/);
  assert.deepEqual(await readdir(join(folder, 'out')), ['resume.pdf']);
});

// Asks for the key of a page, the repo's own when page is undefined. The browser it names does not exist, so a run
// that starts one fails.
async function keyOf(t, { stats = goodStats, page, font = true } = {}) {
  const folder = await makeFolder(t);
  const args = ['--stats', join(folder, 'stats.json'), '--key'];
  await writeFile(join(folder, 'stats.json'), typeof stats === 'string' ? stats : JSON.stringify(stats));
  if (page !== undefined) {
    await writeFile(join(folder, 'page.html'), page);
    if (font) await writeFile(join(folder, 'inter.woff2'), font === true ? await readFile(pathOf('inter.woff2')) : font);
    args.push('--page', join(folder, 'page.html'));
  }
  return run(args, { channel: 'no-such-browser' });
}

async function goodKey(t, options) {
  const { code, stdout, stderr } = await keyOf(t, options);
  assert.equal(code, 0, stderr);
  assert.equal(stderr, '');
  assert.match(stdout, /^[0-9a-f]{64}\r?\n$/);
  return stdout.trim();
}

test('key: it follows the rounded numbers', async (t) => {
  const key = await goodKey(t);
  assert.equal(await goodKey(t, { stats: { ...goodStats, best_week_merged_prs: 699 } }), key);
  assert.equal(await goodKey(t, { stats: { ...goodStats, tests_on_main: 1900 } }), key);
  assert.notEqual(await goodKey(t, { stats: { ...goodStats, best_week_merged_prs: 700 } }), key);
  assert.notEqual(await goodKey(t, { stats: { ...goodStats, tests_on_main: 2000 } }), key);
});

test('key: it follows the text of the page and the font, not the placeholder numbers', async (t) => {
  const key = await goodKey(t);
  assert.equal(await goodKey(t, { page: pageSource }), key);
  assert.equal(await goodKey(t, { page: change(pageSource, testsMark, '<span data-stat="tests_on_main">1+</span>') }), key);
  assert.notEqual(await goodKey(t, { page: change(pageSource, 'SKILLS', 'SKILL') }), key);
  assert.notEqual(await goodKey(t, { page: pageSource, font: 'another font' }), key);
});

test('key: CRLF and LF line ends give the same one', async (t) => {
  const lf = pageSource.replaceAll('\r\n', '\n');
  assert.equal(await goodKey(t, { page: lf }), await goodKey(t, { page: change(lf, /\n/g, '\r\n') }));
});

for (const [what, options, reason] of [
  ['stats that are not JSON', { stats: '{' }, /is not JSON/],
  ['schema 2', { stats: { ...goodStats, schema: 2 } }, /schema .* is not 3/],
  ['a number under 100', { stats: { ...goodStats, tests_on_main: 99 } }, /tests_on_main .* at least 100/],
  ['an unknown mark', { page: insertAtEndOfBox('<span data-stat="projects_total"></span>') }, /unknown mark.*projects_total/],
  ['a missing mark', { page: change(pageSource, testsMark, '$1') }, /no mark.*tests_on_main/],
  ['a mark it cannot fill', { page: insertAtEndOfBox("<span data-stat='tests_on_main'>1</span>") }, /cannot be filled/],
  ['a missing font file', { page: pageSource, font: false }, /Inter/],
  ['a page without the font rule', { page: change(pageSource, /<style>@font-face.*<\/style>/, '') }, /Inter/],
]) {
  test(`key: ${what} gives none`, async (t) => {
    const { code, stdout, stderr } = await keyOf(t, options);
    assert.equal(code, 1);
    assert.equal(stdout, '');
    assert.match(stderr, /^The resume key was not made: [^\r\n]+\r?\n$/);
    assert.match(stderr, reason);
  });
}

test('wrong use exits 2 with a usage line', async () => {
  for (const args of [
    [], ['--stats', 'a.json'], ['--out', 'a.pdf'], ['--stats', 'a.json', '--out', 'a.pdf', '--other'],
    ['--key'], ['--stats', 'a.json', '--key', '--out', 'a.pdf'],
  ]) {
    const { code, stdout, stderr } = await run(args);
    assert.equal(code, 2);
    assert.equal(stdout, '');
    assert.match(stderr, /^[^\r\n]*Usage: node resume\/build\.mjs --stats FILE --out FILE[^\r\n]*\r?\n$/);
  }
});
