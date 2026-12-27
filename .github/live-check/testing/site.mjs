// What the test files share: changed copies of client/dist, a stub server on 127.0.0.1 and a runner for
// check.mjs. It is outside test/ because node --test runs every file in there as a test.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';

const checkFile = fileURLToPath(new URL('../check.mjs', import.meta.url));
const built = fileURLToPath(new URL('../../../client/dist/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf' };
export const fallbackList = fileURLToPath(new URL('../lists/fallback.txt', import.meta.url));
export const allLoads = ['light 390', 'light 1280', 'dark 390', 'dark 1280'];
export const normalLoads = (loads) => loads.map((load) => `${load} px`);
export const adBlockLoads = (loads) => loads.map((load) => `${load} px with an ad blocker`);
export const bothPasses = (loads) => [...normalLoads(loads), ...adBlockLoads(loads)];

export let root;
export let good;
export let cssName;
// The script both pages share: it holds the projects and all of the page's text.
export let scriptName;

before(() => {
  assert.ok(existsSync(join(built, 'index.html')), 'client/dist is missing: run npm run build in client first');
  root = mkdtempSync(join(tmpdir(), 'live-check-'));
  good = join(root, 'good');
  cpSync(built, good, { recursive: true });
  // A build from before projects.html, as in a rollback, has only the homepage.
  for (const page of ['index.html', 'projects.html'].filter((name) => existsSync(join(good, name)))) {
    edit(good, page, (html) => html.replace(/^.*fonts\.(googleapis|gstatic)\.com.*\r?\n/gm, ''));
    assert.doesNotMatch(readFileSync(join(good, page), 'utf8'), /googleapis|gstatic/);
  }
  const sheets = readdirSync(join(good, 'assets')).filter((name) => name.endsWith('.css'));
  assert.equal(sheets.length, 1);
  cssName = `assets/${sheets[0]}`;
  const scripts = readdirSync(join(good, 'assets')).filter((name) =>
    name.endsWith('.js') && readFileSync(join(good, 'assets', name), 'utf8').includes('project-details-btn'));
  assert.equal(scripts.length, 1);
  scriptName = `assets/${scripts[0]}`;
});

after(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

export function edit(dir, file, change) {
  const text = readFileSync(join(dir, file), 'utf8');
  const changed = change(text);
  assert.notEqual(changed, text, `nothing changed in ${file}`);
  writeFileSync(join(dir, file), changed);
}

export function copy(file, change) {
  const dir = mkdtempSync(join(root, 'copy-'));
  cpSync(good, dir, { recursive: true });
  edit(dir, file, change);
  return dir;
}

export const withCss = (rule) => copy(cssName, (css) => css + rule);
export const withHtml = (html) => copy('index.html', (page) => page.replace('</body>', `${html}</body>`));

// Serves dir. answer(path, count) may return { status, type, body } or { location } to answer the count-th request
// for a path, { drop: true } to close its connection or { hang: true } to never answer it. The file comparison,
// the only visitor that is no browser and sends cache-control: no-cache, gets the files folder instead and is
// logged apart, so a changed page fails only what looks at the page.
export async function startStub(t, dir, answer = () => undefined, files = good) {
  const log = [];
  const fileLog = [];
  const server = createServer((req, res) => {
    const path = req.url === '/' ? '/index.html' : req.url;
    const send = (status, type, body) => res.writeHead(status, { 'content-type': type }).end(body);
    const sendFile = (folder) => {
      if (!existsSync(join(folder, path))) return send(404, 'text/plain', 'Not Found');
      return send(200, types[extname(path)] ?? 'application/octet-stream', readFileSync(join(folder, path)));
    };
    if (!req.headers['user-agent']?.includes('Mozilla') && req.headers['cache-control'] === 'no-cache') {
      fileLog.push({ method: req.method, path, cacheControl: req.headers['cache-control'] });
      return sendFile(files);
    }
    log.push({ method: req.method, path });
    const special = answer(path, log.filter((entry) => entry.path === path).length);
    if (special?.location) return res.writeHead(302, { location: special.location }).end();
    if (special?.drop) return res.destroy();
    if (special?.hang) return undefined;
    if (special) return send(special.status ?? 200, special.type, special.body);
    if (path.startsWith('/api/counter/')) return send(200, 'application/json', '{"value":0}');
    return sendFile(dir);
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
  return { url: `http://127.0.0.1:${server.address().port}/`, log, fileLog, count: (path) => log.filter((entry) => entry.path === path).length };
}

// A second server for the outside world, on a port of its own: a refusal counts as one only from another site.
// answer works as in startStub; every other address is good.
export async function startOutside(t, answer = () => undefined) {
  return startStub(t, good, (path, count) => answer(path, count) ?? { type: 'text/html', body: '<!doctype html><title>Fine</title>' });
}

// Only the page's own links are changed: React has https:// addresses of its own in the same file.
export function siteWithLinksTo(outside) {
  const dir = copy(scriptName, (script) => script.replace(/(href|demoLink|repoLink):(["'`])https:\/\//g, `$1:$2${outside.url}`));
  assert.doesNotMatch(readFileSync(join(dir, scriptName), 'utf8'), /(href|demoLink|repoLink):\s*["'`]https:/);
  return dir;
}

// Asynchronous on purpose: spawnSync would block the stub server in this process. The links are left out unless
// env turns them on: they lead to other sites, and no test request may leave this machine. For the same reason no
// test downloads the public lists: without --lists they are looked for where nothing answers, unless the test
// names a stub.
export async function check(args, env = {}) {
  const screenshots = mkdtempSync(join(root, 'screenshots-'));
  const childEnv = {
    ...process.env,
    ATTEMPTS: '1',
    WAIT: '0',
    LIVE_CHECK_LINKS: 'off',
    LIVE_CHECK_SCREENSHOTS: screenshots,
    LIVE_CHECK_LISTS_BASE: 'http://127.0.0.1:9',
    ...env,
  };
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
    ok: lines.filter((line) => line.startsWith('OK ') && !/^OK \S+ files$/.test(line)),
    fail: lines.filter((line) => line.startsWith('FAIL ') && !/^FAIL \S+ files: /.test(line)),
    filesOk: lines.filter((line) => /^OK \S+ files$/.test(line)),
    filesFail: lines.filter((line) => /^FAIL \S+ files: /.test(line)),
    summary: lines.filter((line) => line.startsWith('Live check ')),
    errors: lines.filter((line) => line.startsWith('::error::')),
    warnings: lines.filter((line) => /^(::warning::|Warning: )/.test(line)),
    last: lines.at(-1),
    screenshots: readdirSync(screenshots),
  };
}

export function assertLoads(lines, word, url, loads, output) {
  assert.equal(lines.length, loads.length, output);
  for (const load of loads) {
    const start = `${word} ${url} ${load}`;
    assert.ok(lines.some((line) => line === start || line.startsWith(`${start}: `)), `no ${word} line for ${load}\n${output}`);
  }
}

export function assertOnlyReads({ log }) {
  const counter = log.filter(({ path }) => path.startsWith('/api/counter/'));
  assert.ok(counter.length > 0, 'the page asked the counter for nothing');
  assert.deepEqual(counter.filter(({ path }) => !path.endsWith('/')), []);
  assert.deepEqual(log.filter(({ method }) => method !== 'GET' && method !== 'HEAD'), []);
}
