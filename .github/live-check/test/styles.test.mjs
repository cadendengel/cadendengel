// Runs check.mjs against changed copies of client/dist on a stub server on 127.0.0.1.
// Run `npm run build` in client first. The Google Fonts links are taken out of the copies, so no request
// leaves this machine.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checkFile = fileURLToPath(new URL('../check.mjs', import.meta.url));
const built = fileURLToPath(new URL('../../../client/dist/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
const allLoads = ['light 390', 'light 1280', 'dark 390', 'dark 1280'];

let root;
let good;
let cssName;

before(() => {
  assert.ok(existsSync(join(built, 'index.html')), 'client/dist is missing: run npm run build in client first');
  root = mkdtempSync(join(tmpdir(), 'live-check-'));
  good = join(root, 'good');
  cpSync(built, good, { recursive: true });
  edit(good, 'index.html', (html) => html.replace(/^.*fonts\.(googleapis|gstatic)\.com.*\r?\n/gm, ''));
  assert.doesNotMatch(readFileSync(join(good, 'index.html'), 'utf8'), /googleapis|gstatic/);
  const sheets = readdirSync(join(good, 'assets')).filter((name) => name.endsWith('.css'));
  assert.equal(sheets.length, 1);
  cssName = `assets/${sheets[0]}`;
});

after(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

function edit(dir, file, change) {
  const text = readFileSync(join(dir, file), 'utf8');
  const changed = change(text);
  assert.notEqual(changed, text, `nothing changed in ${file}`);
  writeFileSync(join(dir, file), changed);
}

function copy(file, change) {
  const dir = mkdtempSync(join(root, 'copy-'));
  cpSync(good, dir, { recursive: true });
  edit(dir, file, change);
  return dir;
}

const withCss = (rule) => copy(cssName, (css) => css + rule);
const withHtml = (html) => copy('index.html', (page) => page.replace('</body>', `${html}</body>`));

// Serves dir. answer(path, count) may return { type, body } or { location } to answer the count-th request for a path.
async function startStub(t, dir, answer = () => undefined) {
  const log = [];
  const server = createServer((req, res) => {
    const path = req.url === '/' ? '/index.html' : req.url;
    log.push({ method: req.method, path });
    const send = (status, type, body) => res.writeHead(status, { 'content-type': type }).end(body);
    if (path.startsWith('/api/counter/')) return send(200, 'application/json', '{"value":0}');
    const special = answer(path, log.filter((entry) => entry.path === path).length);
    if (special?.location) return res.writeHead(302, { location: special.location }).end();
    if (special) return send(200, special.type, special.body);
    if (!existsSync(join(dir, path))) return send(404, 'text/plain', 'Not Found');
    return send(200, types[extname(path)] ?? 'application/octet-stream', readFileSync(join(dir, path)));
  });
  // A wss: address reaches this plain server as bytes that are not HTTP.
  server.on('clientError', (error, socket) => {
    if (error.code?.startsWith('HPE_')) log.push({ method: 'not HTTP', path: '' });
    socket.destroy();
  });
  await new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return { url: `http://127.0.0.1:${server.address().port}/`, log, count: (path) => log.filter((entry) => entry.path === path).length };
}

// Asynchronous on purpose: spawnSync would block the stub server in this process.
async function check(args, env = {}) {
  const screenshots = mkdtempSync(join(root, 'screenshots-'));
  const childEnv = { ...process.env, ATTEMPTS: '1', WAIT: '0', LIVE_CHECK_SCREENSHOTS: screenshots, ...env };
  if (!('GITHUB_ACTIONS' in env)) delete childEnv.GITHUB_ACTIONS;
  const { code, stdout, stderr } = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [checkFile, ...args], { env: childEnv });
    const result = { stdout: '', stderr: '' };
    child.stdout.on('data', (chunk) => { result.stdout += chunk; });
    child.stderr.on('data', (chunk) => { result.stderr += chunk; });
    child.on('error', reject);
    child.on('close', (exitCode) => resolve({ code: exitCode, ...result }));
  });
  const lines = stdout.trimEnd().split(/\r?\n/);
  return {
    code,
    stderr,
    output: stdout + stderr,
    ok: lines.filter((line) => line.startsWith('OK ')),
    fail: lines.filter((line) => line.startsWith('FAIL ')),
    summary: lines.filter((line) => line.startsWith('Live check ')),
    errors: lines.filter((line) => line.startsWith('::error::')),
    last: lines.at(-1),
    screenshots: readdirSync(screenshots),
  };
}

function assertLoads(lines, word, url, loads, output) {
  assert.equal(lines.length, loads.length, output);
  for (const load of loads) {
    assert.ok(lines.some((line) => line.startsWith(`${word} ${url} ${load} px`)), `no ${word} line for ${load}\n${output}`);
  }
}

function assertOnlyReads({ log }) {
  const counter = log.filter(({ path }) => path.startsWith('/api/counter/'));
  assert.ok(counter.length > 0, 'the page asked the counter for nothing');
  assert.deepEqual(counter.filter(({ path }) => !path.endsWith('/')), []);
  assert.deepEqual(log.filter(({ method }) => method !== 'GET' && method !== 'HEAD'), []);
}

async function assertFails(t, dir, loads, message, answer) {
  const stub = await startStub(t, dir, answer);
  const result = await check(['--dist', good, stub.url]);
  assert.equal(result.code, 1, result.output);
  assertLoads(result.fail, 'FAIL', stub.url, loads, result.output);
  assertLoads(result.ok, 'OK', stub.url, allLoads.filter((load) => !loads.includes(load)), result.output);
  for (const line of result.fail) assert.match(line, message);
  assertOnlyReads(stub);
  return result;
}

test('the same build passes in both themes and widths, and no visit is counted', async (t) => {
  const stub = await startStub(t, good);
  const result = await check(['--dist', good, stub.url]);
  assert.equal(result.code, 0, result.output);
  assertLoads(result.ok, 'OK', stub.url, allLoads, result.output);
  assert.equal(result.fail.length, 0);
  assert.equal(result.summary.length, 1);
  assert.equal(result.last, result.summary[0]);
  assert.deepEqual(result.screenshots, []);
  assertOnlyReads(stub);
});

test('an emptied stylesheet fails', async (t) => {
  await assertFails(t, copy(cssName, () => ''), allLoads, /\.hero-grid display is block, expected grid/);
});

test('a stylesheet answered as a web page fails', async (t) => {
  await assertFails(t, good, allLoads, /stylesheet \S+\.css was served as text\/html/, (path) =>
    path === `/${cssName}` ? { type: 'text/html', body: '<!doctype html><title>Not a stylesheet</title>' } : undefined);
});

test('a script that is not there fails', async (t) => {
  await assertFails(t, withHtml('<script src="/gone.js"></script>'), allLoads, /script \S+\/gone\.js answered 404/);
});

test('another dark background fails only the dark loads', async (t) => {
  await assertFails(t, withCss('[data-theme=dark]{--bg:#123456}'), ['dark 390', 'dark 1280'],
    /body background color is rgb\(18, 52, 86\), expected rgb\(/);
});

test('another body font fails', async (t) => {
  await assertFails(t, withCss('body{font-family:Georgia,serif}'), allLoads, /body font family is Georgia, serif, expected /);
});

test('a hero that is not a grid fails', async (t) => {
  await assertFails(t, withCss('.hero-grid{display:block}'), allLoads, /\.hero-grid display is block, expected grid/);
});

// With overflow on both html and body the body scrolls, not the window, and only the body's own width shows it.
for (const [name, style] of [
  ['the window', ''],
  ['the page body', '<style>html,body{overflow:auto}</style>'],
]) {
  test(`sideways scrolling of ${name} fails only at the width where it happens`, async (t) => {
    await assertFails(t, withHtml(`${style}<div style="width:600px;height:1px"></div>`), ['light 390', 'dark 390'],
      /the page scrolls sideways: it is \d+ px wide in a 390 px window/);
  });
}

test('requests that are not reads never reach the server', async (t) => {
  const stub = await startStub(t, withHtml(`<script>
    fetch('/api/counter/v1/x/y/up', { method: 'POST' }).catch(() => {});
    navigator.sendBeacon('/beacon', 'x');
    fetch('/api/counter/v1/x/y/up?z=1').catch(() => {});
  </script>`));
  const result = await check(['--dist', good, stub.url]);
  assert.equal(result.code, 0, result.output);
  assert.deepEqual(stub.log.filter(({ method }) => method !== 'GET'), []);
  assert.equal(stub.count('/api/counter/v1/x/y/?z=1'), 4);
  assert.deepEqual(stub.log.filter(({ path }) => /\/up\b/.test(path)), []);
});

// Page scripts that count a visit where page.route does not see it. The read that arrives instead proves
// that the script ran, except while the page closes: then the stopped request is dropped with the page.
const up = '/api/counter/v1/x/y/up';
for (const [name, script, closing = false] of [
  ['from a popup', `window.open('${up}')`],
  ['through a redirect', `fetch('/moved')`],
  ['through a redirect in a popup', `window.open('/moved')`],
  ['through a redirect in a frame', `document.body.append(Object.assign(document.createElement('iframe'), { src: '/moved' }))`],
  ['from a worker through a redirect', `new Worker(URL.createObjectURL(new Blob(["fetch('" + location.origin + "/moved')"])))`],
  ['while the page closes', `addEventListener('pagehide', () => fetch('${up}', { keepalive: true }))`, true],
  ['while the page closes, as a beacon', `addEventListener('pagehide', () => navigator.sendBeacon('${up}', 'x'))`, true],
]) {
  test(`a visit counted ${name} never reaches the server`, async (t) => {
    const stub = await startStub(t, withHtml(`<script>${script}</script>`), (path) =>
      path === '/moved' ? { location: up } : undefined);
    const result = await check(['--dist', good, stub.url]);
    assert.equal(result.code, 0, result.output);
    assertOnlyReads(stub);
    if (!closing) assert.equal(stub.count('/api/counter/v1/x/y/'), 4, JSON.stringify(stub.log));
  });
}

// Chrome opens these addresses ahead of time, unseen by page.route and the browser's session. Edge starts none
// of them here, so only a run with Chrome (as in CI) proves the guard.
for (const [name, kind, address] of [
  ['prefetched', 'prefetch', up],
  ['prerendered', 'prerender', up],
  ['prefetched through a redirect', 'prefetch', '/moved'],
  ['prerendered through a redirect', 'prerender', '/moved'],
]) {
  test(`a visit ${name} by speculation rules never reaches the server`, async (t) => {
    const rules = JSON.stringify({ [kind]: [{ urls: [address] }] });
    const stub = await startStub(t, withHtml(`<script type="speculationrules">${rules}</script>`), (path) =>
      path === '/moved' ? { location: up } : undefined);
    const result = await check(['--dist', good, stub.url]);
    assert.equal(result.code, 0, result.output);
    assertOnlyReads(stub);
    assert.equal(stub.count('/moved'), 0);
  });
}

// No request guard sees a WebSocket's handshake, which is a GET the counter would count. The request for /opened
// proves that the script ran.
const socket = (scheme) => `new WebSocket('${scheme}://' + location.host + '${up}'); fetch('/opened');`;
const socketFiles = {
  '/socket.js': { type: 'text/javascript', body: socket('ws') },
  '/socket.html': { type: 'text/html', body: `<!doctype html><title>Popup</title><script>${socket('ws')}</script>` },
};
for (const [name, script] of [
  ['a WebSocket', socket('ws')],
  ['a secure WebSocket', socket('wss')],
  ['a WebSocket in a worker', "new Worker('/socket.js')"],
  ['a WebSocket in a popup', "window.open('/socket.html')"],
]) {
  test(`a visit counted through ${name} never reaches the server`, async (t) => {
    const stub = await startStub(t, withHtml(`<script>${script}</script>`), (path) => socketFiles[path]);
    const result = await check(['--dist', good, stub.url]);
    assert.equal(result.code, 0, result.output);
    assertOnlyReads(stub);
    assert.equal(stub.count('/opened'), 4, JSON.stringify(stub.log));
  });
}

test('an empty stylesheet first and the right one later passes, and only the failed load is opened again', async (t) => {
  const stub = await startStub(t, good, (path, count) =>
    path === `/${cssName}` && count === 1 ? { type: 'text/css', body: '' } : undefined);
  const result = await check(['--dist', good, stub.url], { ATTEMPTS: '3' });
  assert.equal(result.code, 0, result.output);
  assertLoads(result.ok, 'OK', stub.url, allLoads, result.output);
  assert.equal(result.fail.length, 0, result.output);
  assert.equal(stub.count('/index.html'), 5);
  assert.deepEqual(result.screenshots, []);
});

test('a site that stays wrong fails after ATTEMPTS tries, and the next URL is still checked', async (t) => {
  const bad = await startStub(t, copy(cssName, () => ''));
  const fine = await startStub(t, good);
  const result = await check(['--dist', good, bad.url, fine.url], { ATTEMPTS: '2', GITHUB_ACTIONS: 'true' });
  assert.equal(result.code, 1, result.output);
  assertLoads(result.fail, 'FAIL', bad.url, allLoads, result.output);
  assertLoads(result.ok, 'OK', fine.url, allLoads, result.output);
  assert.equal(bad.count('/index.html'), 8);
  assert.equal(fine.count('/index.html'), 4);
  assert.equal(result.summary.length, 1, result.output);
  assert.equal(result.last, result.summary[0]);
  assert.deepEqual(result.errors, [`::error::${result.summary[0]}`]);
  assert.equal(result.screenshots.filter((name) => name.endsWith('.png')).length, 4);
  assertOnlyReads(bad);
  assertOnlyReads(fine);
});

test('a reference build without its stylesheet or project cards fails', async (t) => {
  const noStyles = copy('index.html', (html) => html.replace(/<link rel="stylesheet"[^>]*>/, ''));
  const noCards = copy('index.html', (html) => html.replace('id="root"', 'id="other"'));
  // The first site is the same broken build, so nothing differs. The second is good: waiting for cards that
  // never come takes long enough on one side.
  for (const [reference, site, message] of [
    [noStyles, noStyles, /reference build: no stylesheet from \/assets\//],
    [noCards, good, /reference build: \.project-card is missing/],
  ]) {
    const stub = await startStub(t, site);
    const result = await check(['--dist', reference, stub.url]);
    assert.equal(result.code, 1, result.output);
    assertLoads(result.fail, 'FAIL', stub.url, allLoads, result.output);
    for (const line of result.fail) assert.match(line, message);
  }
});

test('a browser that is not there is a failure with a clear message', async () => {
  const result = await check(['--dist', good, 'http://127.0.0.1:9/'], { LIVE_CHECK_CHANNEL: 'no-such-browser' });
  assert.equal(result.code, 1, result.output);
  assert.match(result.last, /^Live check failed: the browser "no-such-browser" did not start .*LIVE_CHECK_CHANNEL/);
});

test('wrong use exits 2 with a usage line', async () => {
  const url = 'http://127.0.0.1:9/';
  for (const [args, env] of [
    [['--dist', good]],
    [['--dist', root, url]],
    [[url]],
    [['--dist', good, 'not-an-address']],
    [['--dist', good, '--other', url]],
    [['--dist', good, url], { ATTEMPTS: '0' }],
    [['--dist', good, url], { WAIT: '-1' }],
  ]) {
    const result = await check(args, env);
    assert.equal(result.code, 2, `${args.join(' ')}\n${result.output}`);
    assert.match(result.stderr, /^Usage: /m);
  }
});
