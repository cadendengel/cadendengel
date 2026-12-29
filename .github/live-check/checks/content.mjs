// Is everything on the page, and does it work? Compares the title, headings, project cards and picture
// addresses with the reference build, and fails on a hidden or empty section, a broken picture, an error in the
// console, a failed request and, on a page that has one, a visit counter without a number.

const waitTimeout = 15_000;

// The pictures and the counter may each take waitTimeout.
export const timeout = 45_000;

// Collects what goes wrong from before the page is opened. Errors the live check causes itself, by stopping
// every WebSocket and every request that is not a read, are left out.
export function watch(page) {
  const errors = [];
  const requests = new Map();
  const isRead = (request) => ['GET', 'HEAD'].includes(request.method());
  page.on('console', (message) => {
    if (message.type() !== 'error' || /^WebSocket connection to /.test(message.text())) return;
    errors.push({ text: `console error: ${message.text()}`, url: message.location().url, message: message.text() });
  });
  page.on('pageerror', (error) => errors.push({ text: `uncaught page error: ${error?.message ?? error}` }));
  page.on('response', (response) => {
    if (response.status() >= 400) requests.set(response.request(), `answered ${response.status()}`);
  });
  page.on('requestfailed', (request) => {
    // An error status says more than the browser giving up on the same request.
    if (requests.has(request)) return;
    // Browsers cancel requests for a clip as a normal part of loading and playing it.
    if (request.resourceType() === 'media' && request.failure()?.errorText === 'net::ERR_ABORTED') return;
    requests.set(request, isRead(request) ? `failed (${request.failure()?.errorText ?? 'no reason given'})` : null);
  });
  return { errors, requests };
}

// The console names a counted visit by the address the page asked for, the request by the read sent instead.
const sameAddress = (url) => url.split('#')[0].replace(/(\/api\/counter\/[^?]*\/)up(?=$|\?)/, '$1');

function watchedProblems({ errors, requests }) {
  const known = new Set([...requests.keys()].map((request) => sameAddress(request.url())));
  const problems = errors
    // The browser also writes a failed request to the console, without its address in the text.
    .filter(({ message, url }) => !(message?.startsWith('Failed to load resource') && known.has(sameAddress(url))))
    .map(({ text }) => text);
  for (const [request, outcome] of requests) {
    if (outcome) problems.push(`request ${request.url()} ${outcome}`);
  }
  return [...new Set(problems)];
}

export async function measure(page, files, watched, { sections }) {
  const content = await page.evaluate(async (limit) => {
    const texts = (selector) =>
      [...document.querySelectorAll(selector)].map((element) => element.textContent.replace(/\s+/g, ' ').trim());
    const pause = () => new Promise((done) => setTimeout(done, 50));
    const address = (image) => {
      const url = image.currentSrc || image.src;
      return url.startsWith(`${location.origin}/`) ? url.slice(location.origin.length) : url;
    };

    const headings = texts('h2, h3');
    const cards = texts('.project-title');
    const pictures = [];
    let deadline = Date.now() + limit;
    for (const image of document.querySelectorAll('img')) {
      image.scrollIntoView({ block: 'center', behavior: 'instant' });
      while (!image.complete && Date.now() < deadline) await pause();
      pictures.push({ address: address(image), complete: image.complete, width: image.naturalWidth });
    }
    // The body scrolls instead of the window when both have an overflow.
    for (const element of [document.documentElement, document.body]) {
      element.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }

    const readCounter = () => {
      const card = document.querySelector('.traffic-card');
      if (!card) return null;
      const read = (selector) => [...card.querySelectorAll(selector)].map((element) => element.textContent.trim());
      return { title: read('.traffic-label').join(' '), values: read('.traffic-value') };
    };
    deadline = Date.now() + limit;
    let counter = readCounter();
    while (counter?.values.includes('Loading...') && Date.now() < deadline) {
      await pause();
      counter = readCounter();
    }
    return { title: document.title, headings, cards, pictures, counter };
  }, waitTimeout);

  const sectionProblems = [];
  for (const selector of sections) {
    const section = page.locator(selector).first();
    if (!await section.isVisible()) sectionProblems.push(`${selector} is not visible`);
    else if (!(await section.innerText()).trim()) sectionProblems.push(`${selector} has no text`);
  }
  return { ...content, sectionProblems, watchedProblems: watchedProblems(watched) };
}

export function compare(site, reference, { counter }) {
  const addresses = ({ pictures }) => pictures.map(({ address }) => address);
  return [
    ...titleProblems(site.title, reference.title),
    ...listProblems('heading', site.headings, reference.headings),
    ...listProblems('project card', site.cards, reference.cards),
    ...listProblems('picture', addresses(site), addresses(reference)),
    ...site.sectionProblems,
    ...pictureProblems(site.pictures),
    ...(counter ? counterProblems(site.counter) : []),
    ...site.watchedProblems,
  ];
}

function titleProblems(found, expected) {
  if (!expected) return ['reference build: the page has no title'];
  return found === expected ? [] : [`the page title is "${found}", expected "${expected}"`];
}

function listProblems(what, found, expected) {
  // A broken reference would make a broken site look right.
  if (expected.length === 0) return [`reference build: no ${what} on the page`];
  const without = (list, other) => {
    const rest = [...other];
    return list.filter((item) => {
      const i = rest.indexOf(item);
      if (i >= 0) rest.splice(i, 1);
      return i < 0;
    });
  };
  const problems = [
    ...without(expected, found).map((item) => `${what} "${item}" is missing`),
    ...without(found, expected).map((item) => `${what} "${item}" is not in the reference build`),
  ];
  if (problems.length === 0 && found.some((item, i) => item !== expected[i])) {
    problems.push(`${what}s are in another order: "${found.join('", "')}", expected "${expected.join('", "')}"`);
  }
  return problems;
}

// The page hides a picture that did not load, so the img element is judged, not what is visible.
function pictureProblems(pictures) {
  return pictures.filter(({ complete, width }) => !complete || width === 0).map(({ address, complete }) =>
    `picture ${address} ${complete ? 'is broken' : `did not load in ${waitTimeout / 1000} s`}`);
}

function counterProblems(counter) {
  const problem = 'the visit counter shows no number';
  if (!counter) return [`${problem}: it is not on the page`];
  const { title, values } = counter;
  const isNumber = (value) => /^\d{1,3}(,\d{3})*$/.test(value);
  if (title === 'Website Traffic' && values.length === 2 && values.every(isNumber)) return [];
  const waited = values.includes('Loading...') ? ` after ${waitTimeout / 1000} s` : '';
  return [`${problem}: it is titled "${title}" and shows ${values.map((value) => `"${value}"`).join(' and ') || 'nothing'}${waited}`];
}
