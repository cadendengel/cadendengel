// Tests check-live.sh (and the check-site.sh it calls) against a stub server on 127.0.0.1, and the
// page check by calling check-site.sh directly.
// The good page is client/index.html itself, so this also fails when the page title and
// EXPECTED_TITLE in check-site.sh differ.
// Run from anywhere (Git Bash on Windows): node .github/scripts/check-live.test.mjs
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const goodPage = readFileSync(new URL('../../client/index.html', import.meta.url));
const good = { status: 200, body: goodPage };
const oldTitle = { status: 200, body: '<title>An old title</title>' };
const forbidden = { status: 403, body: 'Forbidden' };
// The good page with a link added the way the build adds its stylesheet.
const linking = (html) => ({ status: 200, body: goodPage.toString().replace('</head>', `${html}\n</head>`) });
const link = (href) => `<link rel="stylesheet" crossorigin href="${href}">`;
const built = (href) => linking(link(href));
// Places where a stylesheet link is only text, or not part of the page: a browser loads none of them.
// The stylesheet itself answers well, like an old file that is still in the bucket.
const disguises = {
  'script-capitals': (html) => `<SCRIPT>const old = '${html}';</SCRIPT>`,
  'script-mixed': (html) => `<Script type="a>b">const a = '</scripts>${html}';</sCRIPT >`,
  'script-open': (html) => `<script>const old = '${html}';`,
  style: (html) => `<style>/* ${html} */</style>`,
  textarea: (html) => `<textarea>${html}</textarea>`,
  noscript: (html) => `<noscript>${html}</noscript>`,
  'noscript-capitals': (html) => `<NOSCRIPT>${html}</NOSCRIPT>`,
  template: (html) => `<template>${html}</template>`,
  'template-nested': (html) => `<TEMPLATE id="a"><template></template>${html}</TEMPLATE>`,
  'meta-content': (html) => `<meta name="old" content='${html}'>`,
  'icon-title': (html) => `<link rel="icon" href="/img/cdl.png" title='${html.slice(5)}'>`,
  'unclosed-value': (html) => `<meta name="old" content='${html}`,
  declaration: (html) => `<?old ${html}`,
};
const css = (type) => ({ status: 200, type, body: 'body { margin: 0; }' });

// Each path answers with its list in order and then keeps repeating the last answer.
// Every case has its own paths, so the cases can run at the same time.
const answers = {
  '/both-good/a': [good],
  '/both-good/b': [good],
  '/late/a': [oldTitle, oldTitle, good],
  '/one-403/bad': [forbidden],
  '/one-403/good': [good],
  '/wrong-title/a': [oldTitle],
  '/page-ok/a': [built('/assets/ok.css')],
  '/assets/ok.css': [css('text/css')],
  // Another attribute order, over two lines.
  '/page-charset/a': [linking('<link href="/assets/charset.css"\n crossorigin rel="stylesheet">')],
  '/assets/charset.css': [css('text/css; charset=utf-8')],
  '/page-moved/a': [built('/assets/moved.css')],
  '/assets/moved.css': [css('text/css')],
  '/page-403/a': [built('/assets/forbidden.css')],
  '/assets/forbidden.css': [forbidden],
  '/page-html/a': [built('/assets/html.css')],
  '/assets/html.css': [css('text/html')],
  '/page-fonts-only/a': [good],
  '/page-comment-only/a': [linking(`<!-- ${link('/assets/unused-comment.css')} -->`)],
  '/page-comment-lines/a': [linking(`<!-- An old build:\n${link('/assets/unused-lines.css')}\n-->`)],
  '/page-comment-open/a': [linking(`<!-- ${link('/assets/unused-open.css')}`)],
  '/page-script-text/a': [linking(`<script>const old = '${link('/assets/unused-script.css')}';</script>`)],
  '/page-comment-403/a': [linking(`<!-- ${link('/assets/unused-first.css')} -->\n${link('/assets/live-403.css')}`)],
  '/assets/live-403.css': [forbidden],
  '/page-noscript-403/a': [linking(`<noscript>${link('/assets/unused-noscript.css')}</noscript>${link('/assets/noscript-live-403.css')}`)],
  '/assets/unused-noscript.css': [css('text/css')],
  '/assets/noscript-live-403.css': [forbidden],
  // The live link stands between comments and after a script whose text opens a comment.
  '/page-comment-ok/a': [linking(`<!--><!-- a --><script>const open = '<!--';</script>${link('/assets/live-ok.css')}<!-- b -->`)],
  '/assets/live-ok.css': [css('text/css')],
  // The same with a live link after each of those that end.
  '/page-disguises-ok/a': [linking(`${Object.entries(disguises)
    .filter(([name]) => !['script-open', 'unclosed-value'].includes(name))
    .map(([name, disguise]) => disguise(link(`/assets/disguised-${name}.css`))).join('\n')}
    <!-- a --!>${link('/assets/after-disguises.css')}`)],
  '/assets/after-disguises.css': [css('text/css')],
  '/page-old-title/a': [{ status: 200, body: '<title>An old title</title><link rel="stylesheet" href="/assets/unused.css">' }],
  '/title-only/a': [built('/assets/title-only.css')],
  '/title-only/b': [built('/assets/title-only.css')],
};
for (const [name, disguise] of Object.entries(disguises)) {
  answers[`/page-disguise/${name}`] = [linking(disguise(link(`/assets/disguise-${name}.css`)))];
  answers[`/assets/disguise-${name}.css`] = [css('text/css')];
}
const requests = {};
const hosts = {};

const answer = (req, res) => {
  hosts[req.url] = req.headers.host;
  const count = (requests[req.url] = (requests[req.url] ?? 0) + 1);
  const list = answers[req.url] ?? [{ status: 404, body: 'Not found' }];
  const { status, body, type = 'text/html; charset=utf-8', location } = list[Math.min(count, list.length) - 1];
  res.writeHead(status, { 'Content-Type': type, ...(location && { Location: location }) });
  res.end(body);
};
const server = createServer(answer);
// A second origin, for a page that redirects away from the address it was asked for.
const other = createServer(answer);
const origin = (of) => `http://127.0.0.1:${of.address().port}`;
// Records requests that would leave this machine: the case that uses it points curl's proxy here.
const proxied = [];
other.on('connect', (req, socket) => {
  proxied.push(req.url);
  socket.destroy();
});

const dir = mkdtempSync(join(tmpdir(), 'check-live-'));

// Asynchronous on purpose: spawnSync would block the stub server in this process.
const bash = (args, env = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn('bash', args, {
      cwd: dir,
      // RETRY_DELAY=0 would switch curl to its own growing backoff, so 1 is the shortest wait.
      env: { ...process.env, RETRY_DELAY: '1', NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1', ...env },
    });
    let output = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output, stderr }));
  });

const run = (attempts, paths) =>
  bash(['check-live.sh', ...paths.map((path) => origin(server) + path)], { ATTEMPTS: String(attempts), WAIT: '0' });

const checkSite = (path, check, env) => bash(['check-site.sh', origin(server) + path, ...(check ? [check] : [])], env);

// check-site.sh says why it failed in exactly one FAIL line (curl adds lines of its own).
const failLine = ({ code, output }) => {
  assert.strictEqual(code, 1, output);
  const lines = output.split('\n').filter((line) => line.startsWith('FAIL '));
  assert.strictEqual(lines.length, 1, output);
  return lines[0];
};

const cases = [
  ['both URLs good at the first try: exit 0, one request each', async () => {
    const { code, output } = await run(3, ['/both-good/a', '/both-good/b']);
    assert.strictEqual(code, 0, output);
    assert.strictEqual(requests['/both-good/a'], 1);
    assert.strictEqual(requests['/both-good/b'], 1);
  }],
  ['an old title first and the right one later: exit 0', async () => {
    const { code, output } = await run(3, ['/late/a']);
    assert.strictEqual(code, 0, output);
    assert.strictEqual(requests['/late/a'], 3);
  }],
  ['one URL always 403: exit 1, and the other URL is still requested', async () => {
    const { code, output } = await run(2, ['/one-403/bad', '/one-403/good']);
    assert.strictEqual(code, 1, output);
    // curl asks three times per try inside check-site.sh.
    assert.strictEqual(requests['/one-403/bad'], 6);
    assert.strictEqual(requests['/one-403/good'], 1);
  }],
  ['a wrong title every time: exit 1 after ATTEMPTS tries', async () => {
    const { code, output } = await run(2, ['/wrong-title/a']);
    assert.strictEqual(code, 1, output);
    assert.strictEqual(requests['/wrong-title/a'], 2);
  }],
  ['no URL: exit 2 and a usage line on stderr', async () => {
    const { code, output, stderr } = await run(2, []);
    assert.strictEqual(code, 2, output);
    assert.match(stderr, /^Usage: /);
  }],
  ['page with a text/css stylesheet: exit 0, the stylesheet requested once', async () => {
    const { code, output } = await checkSite('/page-ok/a', 'page');
    assert.strictEqual(code, 0, output);
    assert.strictEqual(requests['/assets/ok.css'], 1);
  }],
  ['page with a charset after text/css and another attribute order: exit 0', async () => {
    const { code, output } = await checkSite('/page-charset/a', 'page');
    assert.strictEqual(code, 0, output);
    assert.strictEqual(requests['/assets/charset.css'], 1);
  }],
  ['page that redirects: the stylesheet is taken from the final address', async () => {
    answers['/page-redirect/a'] = [{ status: 301, location: `${origin(other)}/page-moved/a`, body: '' }];
    const { code, output } = await checkSite('/page-redirect/a', 'page');
    assert.strictEqual(code, 0, output);
    assert.strictEqual(hosts['/assets/moved.css'], new URL(origin(other)).host);
  }],
  ['page with a 403 stylesheet: exit 1 after curl retries, the FAIL line holds address and status', async () => {
    const line = failLine(await checkSite('/page-403/a', 'page'));
    assert.ok(line.includes(`${origin(server)}/assets/forbidden.css`), line);
    assert.ok(line.includes('403'), line);
    assert.strictEqual(requests['/assets/forbidden.css'], 3);
  }],
  ['page with a text/html stylesheet: exit 1, the FAIL line holds text/html', async () => {
    const line = failLine(await checkSite('/page-html/a', 'page'));
    assert.ok(line.includes('text/html'), line);
  }],
  ['page with only the Google Fonts stylesheet: exit 1, nothing asked of Google', async () => {
    const proxy = origin(other);
    const line = failLine(await checkSite('/page-fonts-only/a', 'page', { https_proxy: proxy, HTTPS_PROXY: proxy }));
    assert.match(line, /no stylesheet/);
    assert.deepStrictEqual(proxied, []);
  }],
  ['page whose only own stylesheet link is in a comment or a script text: exit 1, not requested', async () => {
    for (const [path, name] of [
      ['/page-comment-only/a', 'comment'],
      ['/page-comment-lines/a', 'lines'],
      ['/page-comment-open/a', 'open'],
      ['/page-script-text/a', 'script'],
    ]) {
      const line = failLine(await checkSite(path, 'page'));
      assert.match(line, /no stylesheet/, path);
      assert.strictEqual(requests[`/assets/unused-${name}.css`], undefined);
    }
  }],
  ['page with a commented link before a live one that answers 403: exit 1, the FAIL line is about the live one', async () => {
    const line = failLine(await checkSite('/page-comment-403/a', 'page'));
    assert.ok(line.includes(`${origin(server)}/assets/live-403.css`), line);
    assert.ok(line.includes('answered 403'), line);
    assert.strictEqual(requests['/assets/unused-first.css'], undefined);
  }],
  ['page with a noscript link before a live one that answers 403: exit 1, the FAIL line is about the live one', async () => {
    const line = failLine(await checkSite('/page-noscript-403/a', 'page'));
    assert.ok(line.includes(`${origin(server)}/assets/noscript-live-403.css`), line);
    assert.ok(line.includes('answered 403'), line);
    assert.strictEqual(requests['/assets/unused-noscript.css'], undefined);
  }],
  ['page with comments and a script around its live link: exit 0', async () => {
    const { code, output } = await checkSite('/page-comment-ok/a', 'page');
    assert.strictEqual(code, 0, output);
    assert.strictEqual(requests['/assets/live-ok.css'], 1);
  }],
  ...Object.keys(disguises).map((name) => [`page whose only own stylesheet link is no real link (${name}): exit 1, not requested`, async () => {
    const line = failLine(await checkSite(`/page-disguise/${name}`, 'page'));
    assert.match(line, /no stylesheet/);
    assert.strictEqual(requests[`/assets/disguise-${name}.css`], undefined);
  }]),
  ['page with a live link after all of those: exit 0, only the live one requested', async () => {
    const { code, output } = await checkSite('/page-disguises-ok/a', 'page');
    assert.strictEqual(code, 0, output);
    assert.strictEqual(requests['/assets/after-disguises.css'], 1);
    assert.deepStrictEqual(Object.keys(requests).filter((path) => path.startsWith('/assets/disguised-')), []);
  }],
  ['page with an old title: exit 1, the stylesheet is not requested', async () => {
    const line = failLine(await checkSite('/page-old-title/a', 'page'));
    assert.match(line, /title/);
    assert.strictEqual(requests['/assets/unused.css'], undefined);
  }],
  ['title, named or by default: no stylesheet request', async () => {
    for (const [path, check] of [['/title-only/a', 'title'], ['/title-only/b', undefined]]) {
      const { code, output } = await checkSite(path, check);
      assert.strictEqual(code, 0, output);
    }
    assert.strictEqual(requests['/assets/title-only.css'], undefined);
  }],
];

let failed = 0;
try {
  // Windows checkouts can be CRLF, which bash cannot run.
  for (const name of ['check-live.sh', 'check-site.sh']) {
    const text = readFileSync(new URL(name, import.meta.url), 'utf8');
    writeFileSync(join(dir, name), text.replaceAll('\r', ''));
  }
  for (const stub of [server, other]) {
    await new Promise((resolve, reject) => {
      stub.on('error', reject);
      stub.listen(0, '127.0.0.1', resolve);
    });
  }

  const results = await Promise.allSettled(cases.map(([, test]) => test()));
  results.forEach(({ status, reason }, i) => {
    const [name] = cases[i];
    if (status === 'fulfilled') {
      console.log(`ok   ${name}`);
    } else {
      failed += 1;
      console.error(`FAIL ${name}\n${reason.message}`);
    }
  });
} finally {
  server.close();
  other.close();
  rmSync(dir, { recursive: true, force: true });
}
if (failed) {
  console.error(`${failed} of ${cases.length} cases failed`);
  process.exit(1);
}
console.log(`${cases.length} cases passed`);
