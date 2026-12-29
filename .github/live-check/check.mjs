// Opens each URL in a real browser, in light and dark and at phone and desktop width, and compares its look and
// content with the same page of a fresh build of the same commit (the --dist folder, served on 127.0.0.1). It also
// fails on errors in the page and compares every file of the build byte for byte with what the site serves. The resume
// PDF is the one exception: it only has to be a PDF, because the deploy can print it anew and two prints of the same
// page can differ in bytes. Then it loads each page again with the public ad-block lists on, and fails when they block
// a file of the page or hide its content.
// It never counts a visit. It also asks every link of the page and its project pop-ups once whether it still
// works (checks/links.mjs).
// Usage: node .github/live-check/check.mjs --dist client/dist [--lists <file>] <url> [<url>...]
//   <url>                         a page of the site: its path is / or /projects.html
//   --lists <file>                use the ad-block rules in this file and download none
//   ATTEMPTS=<n>                  tries per check and link (default 5); only failed ones are tried again
//   WAIT=<seconds>                wait between tries (default 20)
//   LIVE_CHECK_TIME_LIMIT=<s>     seconds for the whole run (default 600); then it starts nothing new and fails
//   LIVE_CHECK_CHANNEL=<channel>  installed browser to start (default chrome, msedge on Windows)
//   LIVE_CHECK_SCREENSHOTS=<dir>  where the screenshot of a load's latest failed try goes (default screenshots/
//                                 beside this file); it is removed when the load passes later
//   LIVE_CHECK_LINKS=on|off       whether to check the links (default on)
//   LIVE_CHECK_LISTS_BASE=<url>   where easylist.txt and easyprivacy.txt are (default https://easylist.to/easylist)
// Exit code: 0 every load, file comparison and link is good, 1 one never was, 2 wrong use. A link to another
// site that refuses automated visitors is only a warning.
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium, errors } from 'playwright-core';
import * as links from './checks/links.mjs';
import { blockingRule, buildEngine, downloadLists, hideContent } from './adblock.mjs';
import * as content from './checks/content.mjs';
import * as styles from './checks/styles.mjs';
import * as version from './checks/version.mjs';

// Each check has measure(page, files, watched, expected), run on the site and on the reference, and
// compare(site, reference, expected), which returns a list of problems. expected is the page's entry in pages. A
// check may also have watch(page), called before the page is opened, whose result is measure's third argument, and
// timeout, how long measure may take in ms.
// They measure one after another in this order, the styles first because the content check scrolls the page.
// links is not in this list: it runs once per run, in tryLinks, not in every load.
const checks = [styles, content];

// The pages that can be checked, by path, and what each must have: the elements whose styles are compared
// (selectors), the parts that must be visible and have text (sections) and whether it shows the visit counter.
const pages = new Map([
  ['/', {
    selectors: ['body', '.site-header', '.hero-grid', '.primary-btn', '.project-list', '.project-card'],
    sections: ['#skills', '#projects', '.about', '#contact'],
    counter: true,
  }],
  ['/projects.html', {
    selectors: ['body', '.site-header', '.project-list', '.project-card', '.back-link'],
    sections: ['.site-header', '.project-list', '#contact', 'a[href="/"]:text-is("Back to homepage")'],
    counter: false,
  }],
]);
const pathOf = (url) => new URL(url).pathname;

const themes = ['light', 'dark'];
const widths = [390, 1280];
// How long the last line of a run that gave up may be.
const summaryLength = 400;
const loadTimeout = 30_000;
const renderTimeout = 10_000;
const collectTimeout = 120_000;

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function readOptions() {
  const { values, positionals: urls } = parseArgs({
    options: { dist: { type: 'string' }, lists: { type: 'string' } },
    allowPositionals: true,
  });
  if (!values.dist) throw new Error('--dist is missing');
  const dist = resolve(values.dist);
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`no index.html in ${dist}`);
  if (urls.length === 0) throw new Error('no URL given');
  for (const url of urls) {
    if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) throw new Error(`not a web address: ${url}`);
    if (!pages.has(pathOf(url))) {
      throw new Error(`no page this check knows: ${url} (its path must be ${[...pages.keys()].join(' or ')})`);
    }
  }
  const attempts = process.env.ATTEMPTS || '5';
  if (!/^[1-9]\d*$/.test(attempts)) throw new Error('ATTEMPTS must be a whole number of at least 1');
  const wait = process.env.WAIT || '20';
  if (!/^\d+(\.\d+)?$/.test(wait)) throw new Error('WAIT must be a number of seconds, 0 or more');
  const timeLimit = process.env.LIVE_CHECK_TIME_LIMIT || '600';
  if (!/^\d+(\.\d+)?$/.test(timeLimit) || Number(timeLimit) === 0) {
    throw new Error('LIVE_CHECK_TIME_LIMIT must be a number of seconds above 0');
  }
  const checkLinks = process.env.LIVE_CHECK_LINKS || 'on';
  if (!['on', 'off'].includes(checkLinks)) throw new Error('LIVE_CHECK_LINKS must be on or off');
  // A rollback can bring back a build from before projects.html, while the workflow still names the page.
  const isBuilt = (url) => pathOf(url) === '/' || existsSync(join(dist, pathOf(url)));
  const builtUrls = urls.filter(isBuilt);
  if (builtUrls.length === 0) throw new Error(`${dist} has none of the pages to check: ${urls.join(' ')}`);
  for (const url of urls.filter((address) => !isBuilt(address))) {
    warn(`${url} is not checked: the build has no ${pathOf(url)}`);
  }
  return {
    dist,
    urls: builtUrls,
    checkLinks: checkLinks === 'on',
    lists: values.lists === undefined ? null : readFileSync(values.lists, 'utf8'),
    attempts: Number(attempts),
    wait: Number(wait),
    timeLimit: Number(timeLimit),
    channel: process.env.LIVE_CHECK_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chrome'),
    screenshots: resolve(process.env.LIVE_CHECK_SCREENSHOTS || fileURLToPath(new URL('screenshots/', import.meta.url))),
  };
}

async function serve(dist) {
  const server = createServer(async (req, res) => {
    const send = (status, type, body) => res.writeHead(status, { 'content-type': type }).end(body);
    try {
      const pathname = decodeURIComponent(req.url.split('?')[0]);
      if (pathname.startsWith('/api/counter/')) return send(200, contentTypes['.json'], '{"value":0}');
      const file = resolve(dist, `.${pathname === '/' ? '/index.html' : pathname}`);
      if (!file.startsWith(dist + sep)) throw new Error('outside the dist folder');
      const body = await readFile(file);
      return send(200, contentTypes[extname(file).toLowerCase()] ?? 'application/octet-stream', body);
    } catch {
      return send(404, 'text/plain; charset=utf-8', 'Not Found');
    }
  });
  await new Promise((done, fail) => {
    server.on('error', fail);
    server.listen(0, '127.0.0.1', done);
  });
  return server;
}

// The one rule for every request: null when it must not be sent, or the address to ask for. That address is
// the request's own, except that a counted visit becomes a read.
function readOnlyUrl(method, address) {
  if (!['GET', 'HEAD'].includes(method)) return null;
  const url = new URL(address);
  if (!url.pathname.startsWith('/api/counter/') || !url.pathname.endsWith('/up')) return address;
  url.pathname = url.pathname.slice(0, -'up'.length);
  return url.href;
}

// The page.route handler every load uses. blockedBy returns the ad-block rule for a request, or null; it is asked
// first, about the address the page itself used.
async function handleRequest(route, blockedBy) {
  const request = route.request();
  if (blockedBy(request)) return route.abort('blockedbyclient');
  const url = readOnlyUrl(request.method(), request.url());
  if (url === null) return route.abort();
  return route.continue(url === request.url() ? {} : { url });
}

// No request guard sees a WebSocket's handshake, a GET the counter would count, and page.routeWebSocket misses
// those of workers. So every WebSocket is sent to a proxy that is not there, and all other requests go direct.
// Without <-loopback> the browser would not use the proxy for 127.0.0.1.
const noWebSockets = [
  '--proxy-server=http=direct://;https=direct://;socks=socks5://127.0.0.1:9',
  '--proxy-bypass-list=<-loopback>',
];

// Starts the browser with a profile of its own that turns preloading off: neither page.route nor the browser's
// session sees what Chrome prefetches or prerenders for a page's speculation rules. No switch turns that off,
// only this preference (2 is "never"), and every new context takes it over from the profile.
async function startBrowser(channel) {
  const profile = await mkdtemp(join(tmpdir(), 'live-check-profile-'));
  const removeProfile = () => rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    .catch((error) => console.log(`The browser profile ${profile} was not removed: ${firstLine(error)}`));
  try {
    await mkdir(join(profile, 'Default'));
    await writeFile(join(profile, 'Default', 'Preferences'), JSON.stringify({ net: { network_prediction_options: 2 } }));
    const context = await chromium.launchPersistentContext(profile, { channel, args: noWebSockets });
    return {
      browser: context.browser(),
      close: async () => {
        await context.close();
        await removeProfile();
      },
    };
  } catch (error) {
    await removeProfile();
    throw error;
  }
}

// page.route never sees a popup's requests, the target of a redirect or what a page sends while it closes.
// The browser's own session does, so the same rule is applied there too.
async function guardBrowser(browser) {
  const session = await browser.newBrowserCDPSession();
  session.on('Fetch.requestPaused', ({ requestId, request }) => {
    const url = readOnlyUrl(request.method, request.url);
    const answer = url === null
      ? session.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
      : session.send('Fetch.continueRequest', { requestId, ...(url !== request.url && { url }) });
    // The request may be gone already, for example because its page was closed.
    answer.catch(() => {});
  });
  await session.send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
}

// Records the answer to every stylesheet and script request, under the address the page asked for.
function recordFiles(page) {
  const files = new Map();
  const entry = (request) => {
    let first = request;
    while (first.redirectedFrom()) first = first.redirectedFrom();
    const type = first.resourceType();
    if (type !== 'stylesheet' && type !== 'script') return {};
    const url = first.url().split('#')[0];
    if (!files.has(url)) files.set(url, { type });
    return files.get(url);
  };
  page.on('request', entry);
  page.on('response', (response) => {
    Object.assign(entry(response.request()), {
      status: response.status(),
      contentType: response.headers()['content-type'] ?? '',
    });
  });
  page.on('requestfailed', (request) => {
    entry(request).failure = request.failure()?.errorText ?? 'request failed';
  });
  return files;
}

// The time limit of the whole run. performance.now() counts from the start of the process. Ask stops() only when
// there is something left to start: true means that the time is up, or would be after ms more.
function startLimit(seconds) {
  return {
    gaveUp: false,
    stops(ms = 0) {
      if (performance.now() + ms >= seconds * 1000) this.gaveUp = true;
      return this.gaveUp;
    },
  };
}

const notChecked = 'was not checked: the time was up';

const firstLine = (error) => String(error?.message ?? error).split('\n')[0];

// page.evaluate has no timeout of its own.
async function within(ms, promise, what) {
  let timer;
  const timeout = new Promise((_, fail) => {
    timer = setTimeout(() => fail(new Error(`${what} took over ${ms / 1000} s`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function waitUntilRendered(page) {
  await page.locator('.project-card').first().waitFor({ state: 'attached', timeout: renderTimeout });
  await within(renderTimeout, page.evaluate(async () => {
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    await frame();
    await frame();
    await document.fonts.ready;
    const transitions = document.getAnimations().filter((animation) => animation instanceof CSSTransition);
    await Promise.allSettled(transitions.map((transition) => transition.finished));
  }), 'fonts and transitions');
}

// Opens url in a fresh context, with the ad-block rules of engine when there is one. Hands use() the page, what
// was wrong with loading it and each check's measurements (none for a check that could not measure the page).
async function open(browser, url, { theme, width, engine }, use) {
  const context = await browser.newContext({
    colorScheme: theme,
    viewport: { width, height: 900 },
    serviceWorkers: 'block',
  });
  try {
    const page = await context.newPage();
    const files = recordFiles(page);
    const watched = checks.map((check) => check.watch?.(page));
    const blocked = new Set();
    await page.route('**/*', (route) => handleRequest(route, (request) => {
      const rule = engine && blockingRule(engine, request, url);
      if (rule) blocked.add(`${request.resourceType()} ${request.url()} is blocked by ${rule}`);
      return rule;
    }));
    const problems = [];
    const measured = [];
    try {
      try {
        const response = await page.goto(url, { waitUntil: 'load', timeout: loadTimeout });
        if (response && response.status() >= 400) throw new Error(`the page answered ${response.status()}`);
      } catch (error) {
        if (!(error instanceof errors.TimeoutError)) throw error;
        problems.push(`the page did not finish loading in ${loadTimeout / 1000} s`);
      }
      try {
        await waitUntilRendered(page);
      } catch (error) {
        problems.push(`the page was not rendered in time (${firstLine(error)})`);
      }
      if (engine) {
        problems.push(...await within(renderTimeout, hideContent(page, engine, url), 'applying the hiding rules'));
      }
      for (const [i, check] of checks.entries()) {
        try {
          measured[i] = await within(
            check.timeout ?? renderTimeout,
            check.measure(page, files, watched[i], pages.get(pathOf(url))),
            'measuring the page',
          );
        } catch (error) {
          problems.push(firstLine(error));
        }
      }
    } catch (error) {
      problems.push(firstLine(error));
    }
    return await use({ page, problems: [...blocked, ...problems], measured });
  } finally {
    await context.close();
  }
}

function findProblems(site, reference, expected) {
  const problems = [
    ...site.problems,
    ...reference.problems.map((problem) => `reference build: ${problem}`),
  ];
  checks.forEach((check, i) => {
    if (site.measured[i] && reference.measured[i]) {
      problems.push(...check.compare(site.measured[i], reference.measured[i], expected));
    }
  });
  return problems;
}

function screenshotPath(folder, load) {
  const name = `${load.number}-${new URL(load.url).host}-${load.theme}-${load.width}${load.engine ? '-adblock' : ''}.png`.replace(/[^\w.-]/g, '_');
  return join(folder, name);
}

async function saveScreenshot(page, path, load) {
  try {
    // page.screenshot() waits for a stylesheet that is still loading, so the loading is stopped first. Not with
    // window.stop(): page.evaluate() hangs when the page itself never answered.
    await within(renderTimeout, page.context().newCDPSession(page).then((session) => session.send('Page.stopLoading')), 'stopping the page');
    await page.screenshot({ path, fullPage: true });
    console.log(`Screenshot: ${path}`);
  } catch (error) {
    console.log(`No screenshot of ${describe(load)}: ${firstLine(error)}`);
  }
}

const describe = ({ url, theme, width, engine }) =>
  (theme ? `${url} ${theme} ${width} px${engine ? ' with an ad blocker' : ''}` : `${url} files`);

// Tries every load once, then every file comparison (an item without a theme), and returns the entries that
// still have problems. An entry the time limit leaves out keeps the problems it had.
async function tryItems(browser, referenceUrl, dist, entries, limit, screenshots) {
  const report = (entry, problems) => {
    entry.problems = problems;
    if (problems.length === 0) console.log(`OK ${describe(entry.item)}`);
  };
  // Measured again on every try: a web font the reference missed once must not fail all later tries. It is
  // opened without the ad-block lists, or a file they block would be missing on both sides.
  const references = new Map();
  for (const entry of entries.filter(({ item }) => item.theme)) {
    // Once for the reference and the site together, so that a slow reference does not leave the site unopened.
    if (limit.stops()) break;
    const load = entry.item;
    const { theme, width } = load;
    const path = pathOf(load.url);
    const key = `${path} ${theme} ${width}`;
    if (!references.has(key)) {
      references.set(key, await open(browser, new URL(path, referenceUrl).href, { theme, width }, async (result) => result)
        .catch((error) => ({ problems: [firstLine(error)], measured: [] })));
    }
    const problems = await open(browser, load.url, load, async (site) => {
      const found = findProblems(site, references.get(key), pages.get(path));
      const screenshot = screenshotPath(screenshots, load);
      if (found.length > 0) await saveScreenshot(site.page, screenshot, load);
      else await rm(screenshot, { force: true });
      return found;
    }).catch((error) => [firstLine(error)]);
    report(entry, problems);
  }
  for (const entry of entries.filter(({ item }) => !item.theme)) {
    if (limit.stops()) break;
    report(entry, await version.check(entry.item.url, dist).catch((error) => [firstLine(error)]));
  }
  return entries.filter(({ problems }) => problems.length > 0);
}

// What is known about the links so far. pages holds the URLs whose links are still to be read, addresses every
// address found, with the page it is on; both with the last problem, which is null once an address is settled.
function startLinks(urls) {
  return {
    pages: new Map(urls.map((url) => [url, [notChecked]])),
    addresses: new Map(),
    ownHosts: new Set(urls.map((url) => new URL(url).host)),
    // One check per page, for its in-page links and pop-ups, and one per address.
    total() { return new Set(urls).size + this.addresses.size; },
    unsettled() { return [...this.addresses].filter(([, { problem }]) => problem !== null); },
    failed() { return this.pages.size + this.unsettled().length; },
  };
}

// Reads the links of the pages that are left, then asks every address that is not settled once.
async function tryLinks(browser, state, limit) {
  for (const url of [...state.pages.keys()]) {
    if (limit.stops()) return;
    const problems = await open(browser, url, { theme: 'light', width: 1280 }, async (site) => {
      // Nothing was measured: the page did not open.
      if (site.measured.length === 0) return site.problems;
      state.ownHosts.add(new URL(site.page.url()).host);
      const found = await within(collectTimeout, links.collect(site.page), 'reading the links');
      for (const address of found.addresses) {
        if (!state.addresses.has(address)) state.addresses.set(address, { page: url, problem: notChecked });
      }
      return [...site.problems, ...found.problems];
    }).catch((error) => [firstLine(error)]);
    if (problems.length > 0) state.pages.set(url, problems);
    else state.pages.delete(url);
  }
  const unsettled = state.unsettled();
  if (unsettled.length === 0 || limit.stops()) return;
  await Promise.all(unsettled.map(async ([address, link]) => {
    const { problem = null, warning } = await links.ask(address, state.ownHosts);
    link.problem = problem;
    if (warning) warn(`${address}: ${warning} (linked from ${link.page})`);
  }));
}

// A GitHub Actions command, which shows text on the run's page.
function annotation(kind, text) {
  const escaped = text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  return `::${kind}::${escaped}`;
}

function warn(text) {
  console.log(process.env.GITHUB_ACTIONS ? annotation('warning', text) : `Warning: ${text}`);
}

function fail(summary) {
  if (process.env.GITHUB_ACTIONS) console.log(annotation('error', summary));
  console.log(summary);
  return 1;
}

async function run({ dist, urls, lists, checkLinks, attempts, wait, timeLimit, channel, screenshots }) {
  const limit = startLimit(timeLimit);
  let started;
  try {
    started = await startBrowser(channel);
  } catch (error) {
    return fail(`Live check failed: the browser "${channel}" did not start (${firstLine(error)}). Set LIVE_CHECK_CHANNEL to an installed one.`);
  }
  const { browser } = started;
  let server;
  try {
    await guardBrowser(browser);
    server = await serve(dist);
    const adBlock = buildEngine(lists ?? await downloadLists({ wait, warn }));
    const referenceUrl = `http://127.0.0.1:${server.address().port}/`;
    // All loads without the ad-block lists first, then the same ones with them, and then one file
    // comparison per site: its pages share the files.
    const items = [
      ...[null, adBlock].flatMap((engine) => themes.flatMap((theme) => widths.flatMap((width) =>
        urls.map((url, i) => ({ number: i + 1, url, theme, width, engine }))))),
      ...[...new Set(urls.map((url) => new URL(url).origin))].map((origin) => ({ url: `${origin}/` })),
    ];

    const linkState = startLinks(checkLinks ? urls : []);
    const count = (bad) => `${bad} of ${items.length} checks`
      + (checkLinks ? ` and ${linkState.failed()} of ${linkState.total()} link checks` : '');

    let failed = items.map((item) => ({ item, problems: [notChecked] }));
    for (let attempt = 1; attempt <= attempts && (failed.length > 0 || linkState.failed() > 0); attempt += 1) {
      if (attempt > 1) {
        if (limit.stops(wait * 1000)) break;
        console.log(`Try ${attempt - 1} of ${attempts}: ${count(failed.length)} not good yet, trying again in ${wait} s`);
        await sleep(wait * 1000);
      }
      failed = await tryItems(browser, referenceUrl, dist, failed, limit, screenshots);
      await tryLinks(browser, linkState, limit);
    }

    // Each on one line, so text from the page cannot start a line of its own in the CI log.
    const failures = [
      ...failed.map(({ item, problems }) => `${describe(item)}: ${problems.join('; ')}`),
      ...[...linkState.pages].map(([url, problems]) => `links on ${url}: ${problems.join('; ')}`),
      ...linkState.unsettled().map(([address, { page, problem }]) => `${address}: ${problem} (linked from ${page})`),
    ].map((line) => line.replace(/\s+/g, ' '));
    for (const line of failures) console.log(`FAIL ${line}`);
    if (limit.gaveUp) {
      return fail(`Live check failed: ${count(failed.length)} are wrong, gave up after the time limit of ${timeLimit} s: ${failures[0]}`.slice(0, summaryLength).trimEnd());
    }
    if (failures.length > 0) {
      return fail(`Live check failed: ${count(failed.length)} are wrong after ${attempts} ${attempts === 1 ? 'try' : 'tries'}`);
    }
    console.log(`Live check passed: all ${items.length} checks are good${checkLinks ? ` and none of ${linkState.total()} link checks failed` : ''}`);
    return 0;
  } finally {
    await started.close();
    server?.close();
    server?.closeAllConnections();
  }
}

let options;
try {
  options = readOptions();
} catch (error) {
  console.error(`${error.message}\nUsage: node .github/live-check/check.mjs --dist <folder> [--lists <file>] <url> [<url>...]`);
  process.exitCode = 2;
}
if (options) process.exitCode = await run(options);
