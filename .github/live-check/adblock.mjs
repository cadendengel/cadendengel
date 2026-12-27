// Shows a page the way a visitor with an ad blocker sees it: with the public lists EasyList and EasyPrivacy.
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { FiltersEngine, Request } from '@ghostery/adblocker';

const names = ['easylist.txt', 'easyprivacy.txt'];
const fallbackFile = new URL('lists/fallback.txt', import.meta.url);
const tries = 3;
const downloadTimeout = 30_000;

// Without debug the engine does not keep the rules' own text, which the failures name.
export const buildEngine = (text) => FiltersEngine.parse(text, { debug: true });

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(downloadTimeout) });
  if (!response.ok) throw new Error(`it answered ${response.status}`);
  const text = await response.text();
  if (!text.startsWith('[Adblock Plus')) throw new Error('the answer is not a filter list');
  return text;
}

// The text of both lists. The short list in this repo stands in for one that cannot be had, with a warning.
export async function downloadLists({ wait, warn }) {
  const base = (process.env.LIVE_CHECK_LISTS_BASE || 'https://easylist.to/easylist').replace(/\/+$/, '');
  const texts = await Promise.all(names.map(async (name) => {
    let problem;
    for (let attempt = 1; attempt <= tries; attempt += 1) {
      if (attempt > 1) await sleep(wait * 1000);
      try {
        return await download(`${base}/${name}`);
      } catch (error) {
        problem = error.cause?.message || error.message;
      }
    }
    warn(`The ad-block list ${base}/${name} could not be downloaded in ${tries} tries (${problem}), so the short list lists/fallback.txt is used in its place`);
    return readFile(fallbackFile, 'utf8');
  }));
  return texts.join('\n');
}

// The rule that blocks this request of the page at pageUrl, or null.
export function blockingRule(engine, request, pageUrl) {
  let type = request.resourceType();
  if (type === 'document') type = request.frame().parentFrame() ? 'sub_frame' : 'main_frame';
  const { match, filter } = engine.match(Request.fromRawDetails({ url: request.url(), type, sourceUrl: pageUrl }));
  return match ? filter.rawLine : null;
}

// Applies the generic hiding rules for the classes and ids on the page and returns a problem for each rule that
// hides a section, card, picture or link.
export async function hideContent(page, engine, url) {
  const { classes, ids } = await page.evaluate(() => {
    const elements = [...document.querySelectorAll('*')];
    return {
      classes: [...new Set(elements.flatMap((element) => [...element.classList]))],
      // Not element.id: in a form that can be a field named "id".
      ids: [...new Set(elements.map((element) => element.getAttribute('id')).filter(Boolean))],
    };
  });
  const { hostname, domain } = Request.fromRawDetails({ url });
  const { matches } = engine.matchCosmeticFilters({
    url,
    hostname,
    domain,
    classes,
    ids,
    hrefs: [],
    getRulesFromHostname: false,
    getInjectionRules: false,
    getExtendedRules: false,
  });
  const rules = matches
    .filter(({ filter, exception }) => filter && !exception && !filter.hasCustomStyle())
    .map(({ filter }) => ({ rule: filter.rawLine, selector: filter.getSelector() }));
  const hiding = await page.evaluate((candidates) => {
    const visible = [...document.querySelectorAll('section, .project-card, img, picture, a')]
      .filter((element) => element.checkVisibility());
    // A sheet of its own instead of a style tag, which a content security policy would block.
    const sheet = new CSSStyleSheet();
    const applied = candidates.filter(({ selector }) => {
      try {
        sheet.insertRule(`${selector} { display: none !important; }`);
        return true;
      } catch {
        return false; // The browser does not know this selector; the other rules still count.
      }
    });
    document.adoptedStyleSheets.push(sheet);
    const hidden = visible.filter((element) => !element.checkVisibility());
    return applied
      .map(({ rule, selector }) => ({ rule, count: hidden.filter((element) => element.closest(selector)).length }))
      .filter(({ count }) => count > 0);
  }, rules);
  return hiding.map(({ rule, count }) => `${rule} hides ${count} of the page's sections, cards, pictures and links`);
}
