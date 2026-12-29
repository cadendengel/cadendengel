// Is everything on the page, and does it work? Compares the title, headings, project cards and picture
// addresses and those of the project clips and their still images with the reference build, and fails on a hidden or
// empty section, a broken picture, a clip or still image that does not load, an error in the console, a failed request
// and, on a page that has one, a visit counter without a number.

const waitTimeout = 15_000;

// The pictures, the clips' addresses, the clips with their stills and the counter may each take waitTimeout.
export const timeout = 75_000;

// Collects what goes wrong from before the page is opened. Errors the live check causes itself, by stopping
// every WebSocket and every request that is not a read, are left out.
export function watch(page) {
  const errors = [];
  const requests = new Map();
  // The page removes a video whose clip fails, maybe before it is measured, so every clip it asks for is kept.
  const clips = new Set();
  const isRead = (request) => ['GET', 'HEAD'].includes(request.method());
  page.on('console', (message) => {
    if (message.type() !== 'error' || /^WebSocket connection to /.test(message.text())) return;
    errors.push({ text: `console error: ${message.text()}`, url: message.location().url, message: message.text() });
  });
  page.on('pageerror', (error) => errors.push({ text: `uncaught page error: ${error?.message ?? error}` }));
  page.on('request', (request) => {
    if (request.resourceType() === 'media') clips.add(request.url());
  });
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
  return { errors, requests, clips };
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
  const content = await page.evaluate(async ({ limit, requested }) => {
    const texts = (selector) =>
      [...document.querySelectorAll(selector)].map((element) => element.textContent.replace(/\s+/g, ' ').trim());
    const pause = () => new Promise((done) => setTimeout(done, 50));
    const urlOf = (element) => element.currentSrc || element.src;
    const address = (url) => (url.startsWith(`${location.origin}/`) ? url.slice(location.origin.length) : url);
    // Resolves to a file's address and whether it is 'loaded', 'broken' or still 'waiting' after the limit.
    const load = (element, loadedEvent, url) => new Promise((done) => {
      const settle = (state) => done({ address: address(url), state });
      element.addEventListener(loadedEvent, () => settle('loaded'));
      element.addEventListener('error', () => settle('broken'));
      setTimeout(settle, limit, 'waiting');
      element.src = url;
    });
    const loadStill = (url) => load(new Image(), 'load', url);
    // loadeddata: the first frame is there.
    const loadClip = (url) =>
      load(Object.assign(document.createElement('video'), { muted: true, preload: 'auto' }), 'loadeddata', url);

    const headings = texts('h2, h3');
    const cards = texts('.project-title');
    // Listed before anything scrolls: that starts the clips, and a picture takes the place of a video that fails.
    const images = [...document.querySelectorAll('img')];
    const videos = [...document.querySelectorAll('video')];
    const pictures = [];
    let deadline = Date.now() + limit;
    for (const image of images) {
      image.scrollIntoView({ block: 'center', behavior: 'instant' });
      while (!image.complete && Date.now() < deadline) await pause();
      pictures.push({ address: address(urlOf(image)), complete: image.complete, width: image.naturalWidth });
    }

    // The page names a clip only once its video is on screen. Each video gets an equal share of the limit, so one
    // without a clip does not use up the time of the others.
    const found = [];
    for (const video of videos) {
      video.scrollIntoView({ block: 'center', behavior: 'instant' });
      deadline = Date.now() + limit / videos.length;
      while (!urlOf(video) && Date.now() < deadline) await pause();
      found.push({ still: video.poster, clip: urlOf(video) });
    }
    const stillUrls = found.map(({ still }) => still).filter(Boolean);
    const clipUrls = found.map(({ clip }) => clip).filter(Boolean);
    const goneUrls = requested.filter((url) => !clipUrls.includes(url));
    const [stills, clips, goneClips] = await Promise.all([
      Promise.all(stillUrls.map(loadStill)),
      Promise.all(clipUrls.map(loadClip)),
      Promise.all(goneUrls.map(loadClip)),
    ]);
    const videoAddresses = found.map(({ still, clip }) => ({ still: address(still), clip: address(clip) }));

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
    return { title: document.title, headings, cards, pictures, videoAddresses, stills, clips, goneClips, counter };
  }, { limit: waitTimeout, requested: [...watched.clips] });

  const sectionProblems = [];
  for (const selector of sections) {
    const section = page.locator(selector).first();
    if (!await section.isVisible()) sectionProblems.push(`${selector} is not visible`);
    else if (!(await section.innerText()).trim()) sectionProblems.push(`${selector} has no text`);
  }
  return { ...content, sectionProblems, watchedProblems: watchedProblems(watched) };
}

export function compare(site, reference, { counter }) {
  const addresses = (files) => files.map(({ address }) => address);
  // A rollback can bring back a build without clips, so none on both sides is good.
  const videoFileProblems = (what, found, expected) =>
    (found.length + expected.length > 0 ? listProblems(what, addresses(found), addresses(expected)) : []);
  return [
    ...titleProblems(site.title, reference.title),
    ...listProblems('heading', site.headings, reference.headings),
    ...listProblems('project card', site.cards, reference.cards),
    ...listProblems('picture', addresses(site.pictures), addresses(reference.pictures)),
    ...videoFileProblems('still', site.stills, reference.stills),
    ...videoFileProblems('clip', site.clips, reference.clips),
    ...site.sectionProblems,
    ...pictureProblems(site.pictures),
    ...videoProblems(site.videoAddresses),
    ...fileProblems('still', site.stills),
    ...fileProblems('clip', [...site.clips, ...site.goneClips]),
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
  return fileProblems('picture', pictures.map(({ address, complete, width }) => {
    if (!complete) return { address, state: 'waiting' };
    return { address, state: width === 0 ? 'broken' : 'loaded' };
  }));
}

function fileProblems(what, files) {
  return files.filter(({ state }) => state !== 'loaded').map(({ address, state }) =>
    `${what} ${address} ${state === 'broken' ? 'is broken' : `did not load in ${waitTimeout / 1000} s`}`);
}

function videoProblems(videos) {
  return videos.flatMap(({ still, clip }) => [
    ...(still ? [] : [`the video with ${clip ? `the clip ${clip}` : 'no clip address'} has no still image`]),
    ...(clip ? [] : [`the video with ${still ? `the still ${still}` : 'no still image'} has no clip address`]),
  ]);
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
