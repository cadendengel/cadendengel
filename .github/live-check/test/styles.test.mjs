// Runs check.mjs against changed copies of client/dist on a stub server on 127.0.0.1.
// Run `npm run build` in client first. The Google Fonts links are taken out of the copies, so no request
// leaves this machine.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allLoads, assertLoads, assertOnlyReads, bothPasses, check as runCheck, copy, cssName, fallbackList, good, root,
  startStub, withCss, withHtml,
} from '../testing/site.mjs';

// Every page is opened twice, without and with an ad blocker. These rules block nothing on the page, so both
// passes give the same result.
const check = (args, env) => runCheck(['--lists', fallbackList, ...args], env);

async function assertFails(t, dir, loads, message, answer) {
  const stub = await startStub(t, dir, answer);
  const result = await check(['--dist', good, stub.url]);
  assert.equal(result.code, 1, result.output);
  assertLoads(result.fail, 'FAIL', stub.url, bothPasses(loads), result.output);
  assertLoads(result.ok, 'OK', stub.url, bothPasses(allLoads.filter((load) => !loads.includes(load))), result.output);
  for (const line of result.fail) assert.match(line, message);
  assert.equal(result.filesOk.length, 1, result.output);
  assertOnlyReads(stub);
  return result;
}

test('the same build passes in both themes and widths, and no visit is counted', async (t) => {
  const stub = await startStub(t, good);
  const result = await check(['--dist', good, stub.url]);
  assert.equal(result.code, 0, result.output);
  assertLoads(result.ok, 'OK', stub.url, bothPasses(allLoads), result.output);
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
  assert.equal(stub.count('/api/counter/v1/x/y/?z=1'), 8);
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
    if (!closing) assert.equal(stub.count('/api/counter/v1/x/y/'), 8, JSON.stringify(stub.log));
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
  '/opened': { type: 'text/plain', body: '' },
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
    assert.equal(stub.count('/opened'), 8, JSON.stringify(stub.log));
  });
}

test('an empty stylesheet first and the right one later passes, and only the failed load is opened again', async (t) => {
  const stub = await startStub(t, good, (path, count) =>
    path === `/${cssName}` && count === 1 ? { type: 'text/css', body: '' } : undefined);
  const result = await check(['--dist', good, stub.url], { ATTEMPTS: '3' });
  assert.equal(result.code, 0, result.output);
  assertLoads(result.ok, 'OK', stub.url, bothPasses(allLoads), result.output);
  assert.equal(result.fail.length, 0, result.output);
  assert.equal(stub.count('/index.html'), 9);
  assert.deepEqual(result.screenshots, []);
});

test('a site that stays wrong fails after ATTEMPTS tries, and the next URL is still checked', async (t) => {
  const bad = await startStub(t, copy(cssName, () => ''));
  const fine = await startStub(t, good);
  const result = await check(['--dist', good, bad.url, fine.url], { ATTEMPTS: '2', GITHUB_ACTIONS: 'true' });
  assert.equal(result.code, 1, result.output);
  assertLoads(result.fail, 'FAIL', bad.url, bothPasses(allLoads), result.output);
  assertLoads(result.ok, 'OK', fine.url, bothPasses(allLoads), result.output);
  assert.equal(bad.count('/index.html'), 16);
  assert.equal(fine.count('/index.html'), 8);
  assert.equal(result.summary.length, 1, result.output);
  assert.equal(result.last, result.summary[0]);
  assert.deepEqual(result.errors, [`::error::${result.summary[0]}`]);
  assert.equal(result.screenshots.filter((name) => name.endsWith('.png')).length, 8);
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
    const stub = await startStub(t, site, undefined, reference);
    const result = await check(['--dist', reference, stub.url]);
    assert.equal(result.code, 1, result.output);
    assertLoads(result.fail, 'FAIL', stub.url, bothPasses(allLoads), result.output);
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
    [['--dist', good, url], { LIVE_CHECK_LINKS: 'maybe' }],
  ]) {
    const result = await check(args, env);
    assert.equal(result.code, 2, `${args.join(' ')}\n${result.output}`);
    assert.match(result.stderr, /^Usage: /m);
  }
});
