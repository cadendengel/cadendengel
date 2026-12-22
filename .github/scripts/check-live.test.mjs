// Tests check-live.sh (and the check-site.sh it calls) against a stub server on 127.0.0.1.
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

// Each path answers with its list in order and then keeps repeating the last answer.
// Every case has its own paths, so the cases can run at the same time.
const answers = {
  '/both-good/a': [good],
  '/both-good/b': [good],
  '/late/a': [oldTitle, oldTitle, good],
  '/one-403/bad': [forbidden],
  '/one-403/good': [good],
  '/wrong-title/a': [oldTitle],
};
const requests = {};

const server = createServer((req, res) => {
  const count = (requests[req.url] = (requests[req.url] ?? 0) + 1);
  const list = answers[req.url] ?? [{ status: 404, body: 'Not found' }];
  const { status, body } = list[Math.min(count, list.length) - 1];
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
});

const dir = mkdtempSync(join(tmpdir(), 'check-live-'));

// Asynchronous on purpose: spawnSync would block the stub server in this process.
const run = (attempts, paths) =>
  new Promise((resolve, reject) => {
    const urls = paths.map((path) => `http://127.0.0.1:${server.address().port}${path}`);
    const child = spawn('bash', ['check-live.sh', ...urls], {
      cwd: dir,
      // RETRY_DELAY=0 would switch curl to its own growing backoff, so 1 is the shortest wait.
      env: { ...process.env, ATTEMPTS: String(attempts), WAIT: '0', RETRY_DELAY: '1', NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' },
    });
    let output = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output, stderr }));
  });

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
];

let failed = 0;
try {
  // Windows checkouts can be CRLF, which bash cannot run.
  for (const name of ['check-live.sh', 'check-site.sh']) {
    const text = readFileSync(new URL(name, import.meta.url), 'utf8');
    writeFileSync(join(dir, name), text.replaceAll('\r', ''));
  }
  await new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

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
  rmSync(dir, { recursive: true, force: true });
}
if (failed) {
  console.error(`${failed} of ${cases.length} cases failed`);
  process.exit(1);
}
console.log(`${cases.length} cases passed`);
