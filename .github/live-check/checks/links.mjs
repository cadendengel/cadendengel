// Is any link dead? collect() reads every link of an open page and of its project pop-ups, and ask() asks one
// address whether it is still there. Links have no reference build to compare with, so check.mjs runs this once
// per URL, not in every theme and width.

const stepTimeout = 3_000;
const answerTimeout = 20_000;
// What sites answer to visitors they take for a robot; 999 is LinkedIn's own.
const refusals = [401, 403, 405, 429, 999];

const firstLine = (error) => String(error?.message ?? error).split('\n')[0];

// Returns the web addresses to ask, without their fragments, and what is wrong with the links themselves.
// It clicks only what opens a pop-up, never a link to another page.
export async function collect(page) {
  const addresses = new Set();
  const problems = [];

  const read = async (selector) => {
    const { base, here, links } = await page.evaluate((wanted) => ({
      base: document.baseURI,
      here: location.href,
      links: [...document.querySelectorAll(wanted)].map((link) => {
        const href = link.getAttribute('href');
        const id = href.includes('#') ? href.slice(href.indexOf('#') + 1) : '';
        return { href, id, hasTarget: id === '' || document.getElementById(id) !== null };
      }),
    }), selector);
    for (const { href, id, hasTarget } of links) {
      if (!URL.canParse(href, base)) {
        problems.push(`the link "${href}" is not an address`);
        continue;
      }
      const url = new URL(href, base);
      if (url.protocol === 'mailto:') continue;
      if (!/^https?:$/.test(url.protocol)) {
        problems.push(`the link "${href}" is not a web address`);
        continue;
      }
      url.hash = '';
      if (href.includes('#') && url.href === here.split('#')[0]) {
        // A #project-... link opens a pop-up instead, which is tried below.
        if (!hasTarget && !href.startsWith('#project-')) problems.push(`the link ${href} has no element with the id ${id}`);
      } else addresses.add(url.href);
    }
  };

  await read('a[href]');

  const openers = page.locator('.project-details-btn, a[href^="#project-"]');
  const names = await openers.evaluateAll((elements) => elements.map((element) => (element.matches('a')
    ? `the link ${element.getAttribute('href')}`
    : `the button "${element.getAttribute('aria-label') ?? element.textContent}"`)));
  if (await page.locator('.project-details-btn').count() === 0) problems.push('there is no .project-details-btn to open a pop-up with');

  for (const [i, name] of names.entries()) {
    try {
      await openers.nth(i).click({ timeout: stepTimeout });
      await page.locator('.modal-title').filter({ hasText: /\S/ }).waitFor({ timeout: stepTimeout });
      await read('.modal-panel a[href]');
    } catch (error) {
      problems.push(`${name} opens no pop-up with a title (${firstLine(error)})`);
    }
    // An open pop-up covers what opens the next one.
    try {
      const overlay = page.locator('.modal-overlay');
      if (await overlay.count() === 0) continue;
      await page.locator('.modal-close').click({ timeout: stepTimeout });
      await overlay.waitFor({ state: 'detached', timeout: stepTimeout });
    } catch (error) {
      problems.push(`the pop-up of ${name} does not close, so the ones after it were not opened (${firstLine(error)})`);
      break;
    }
  }
  return { addresses: [...addresses], problems };
}

// Asks for address once. Returns {} when it is good, { warning } when another site refuses automated visitors,
// or { problem }. ownHosts are the hosts of the checked site, which has no reason to refuse.
export async function ask(address, ownHosts) {
  const { host, pathname } = new URL(address);
  const own = ownHosts.has(host);
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(answerTimeout) });
    if (own && /\.pdf$/i.test(pathname)) return await checkPdf(response);
    // The status is enough: the rest of the answer is not read.
    response.body?.cancel().catch(() => {});
    if (response.ok) return {};
    const answer = `answered ${response.status}`;
    return !own && refusals.includes(response.status) ? { warning: answer } : { problem: answer };
  } catch (error) {
    if (error.name === 'TimeoutError') return { problem: `gave no answer in ${answerTimeout / 1000} s` };
    // fetch itself only says "fetch failed"; the reason is in the cause.
    return { problem: `gave no answer (${error.cause?.code ?? firstLine(error.cause ?? error)})` };
  }
}

// The site answers a missing file with a web page or an error, so a PDF, such as the resume, is checked by its
// type and its first bytes too.
async function checkPdf(response) {
  const type = response.headers.get('content-type') ?? 'no content type';
  let problem;
  if (response.status !== 200) problem = `answered ${response.status}`;
  else if (!/^application\/pdf\s*(;|$)/i.test(type)) problem = `was served as ${type}, expected application/pdf`;
  if (problem) {
    response.body?.cancel().catch(() => {});
    return { problem };
  }
  let start = Buffer.alloc(0);
  // Leaving the loop cancels the rest of the answer.
  for await (const chunk of response.body) {
    start = Buffer.concat([start, chunk]);
    if (start.length >= 4) break;
  }
  return start.subarray(0, 4).toString('latin1') === '%PDF' ? {} : { problem: 'is not a PDF: it does not start with %PDF' };
}
