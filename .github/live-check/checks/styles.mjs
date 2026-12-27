// Does the page look like the reference? Compares the computed styles of a few key elements and the loaded
// web fonts with the reference build, and fails on a stylesheet or script that did not load and on a page
// that scrolls sideways.

const selectors = ['body', '.site-header', '.hero-grid', '.primary-btn', '.project-list', '.project-card'];
const fileTypes = {
  stylesheet: /^text\/css\b/i,
  script: /^(text|application)\/(x-)?(java|ecma)script\b/i,
};

export async function measure(page, files) {
  const measured = await page.evaluate((names) => {
    const absolute = (address) => address.split('#')[0];
    const elements = {};
    for (const selector of names) {
      const element = document.querySelector(selector);
      if (!element) continue;
      const style = getComputedStyle(element);
      elements[selector] = {
        'text color': style.color,
        'background color': style.backgroundColor,
        'border color': style.borderColor,
        'font family': style.fontFamily,
        display: style.display,
        'grid columns': style.gridTemplateColumns,
        // Not the computed width: that is "auto" for an inline element such as .primary-btn.
        width: `${element.getBoundingClientRect().width} px`,
      };
    }
    const fonts = [...document.fonts]
      .filter((font) => font.status === 'loaded')
      .map((font) => `${font.family.replace(/["']/g, '')} ${font.weight} ${font.style}`);
    return {
      elements,
      fonts: [...new Set(fonts)].sort().join(', ') || 'none',
      stylesheets: [...document.querySelectorAll('link[rel~="stylesheet"]')].map((link) => absolute(link.href)),
      scripts: [...document.querySelectorAll('script[src]')].map((script) => absolute(script.src)),
      // When the body scrolls instead of the window, only the body's own width shows it.
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      windowWidth: window.innerWidth,
    };
  }, selectors);
  return { ...measured, fileProblems: fileProblems(measured, files) };
}

export function compare(site, reference) {
  const problems = [...site.fileProblems, ...referenceProblems(reference)];
  for (const selector of selectors) {
    const found = site.elements[selector];
    const expected = reference.elements[selector];
    if (!found) problems.push(`${selector} is missing`);
    if (!found || !expected) continue;
    for (const [property, value] of Object.entries(expected)) {
      if (found[property] !== value) {
        problems.push(`${selector} ${property} is ${found[property]}, expected ${value}`);
      }
    }
  }
  if (site.fonts !== reference.fonts) {
    problems.push(`loaded web fonts: ${site.fonts}, expected ${reference.fonts}`);
  }
  if (site.scrollWidth > site.windowWidth) {
    problems.push(`the page scrolls sideways: it is ${site.scrollWidth} px wide in a ${site.windowWidth} px window`);
  }
  return problems;
}

// A broken reference would make a broken site look right, so it fails the load too.
function referenceProblems(reference) {
  const problems = [...reference.fileProblems];
  if (!reference.stylesheets.some((url) => new URL(url).pathname.startsWith('/assets/'))) {
    problems.push('no stylesheet from /assets/');
  }
  for (const selector of selectors) {
    if (!reference.elements[selector]) problems.push(`${selector} is missing`);
  }
  return problems.map((problem) => `reference build: ${problem}`);
}

// files holds every stylesheet and script the page asked for, by address. A stylesheet that is empty or
// served as a web page still counts as loaded in the browser, so the answer itself is checked.
function fileProblems({ stylesheets, scripts }, files) {
  const problems = [];
  for (const [url, { type, status, contentType, failure }] of files) {
    // The answer comes first: the browser also gives up on a file with an error status or a wrong type.
    if (status >= 400) problems.push(`${type} ${url} answered ${status}`);
    else if (status && !fileTypes[type].test(contentType)) {
      problems.push(`${type} ${url} was served as ${contentType || 'no content type'}`);
    } else if (failure) problems.push(`${type} ${url} did not load (${failure})`);
    else if (!status) problems.push(`${type} ${url} got no answer`);
  }
  for (const [type, urls] of [['stylesheet', stylesheets], ['script', scripts]]) {
    for (const url of new Set(urls)) {
      if (/^https?:/.test(url) && !files.has(url)) problems.push(`${type} ${url} was never requested`);
    }
  }
  return problems;
}
