// Fills the two numbers of the resume page from a stats.json and prints the page as a one-page PDF. The output file
// is replaced only when every check has passed; on any failure it stays as it was. The page's text is never printed
// in a message.
// With --key it prints no PDF but the resume's key: one line that changes only when the filled page or its font does.
// Usage: node resume/build.mjs --stats <file> --out <file> [--page <file>]
//        node resume/build.mjs --stats <file> --key [--page <file>]
//   --stats <file>            a stats.json with schema 3, such as client/public/stats.json
//   --out <file>              the PDF to write
//   --key                     print the SHA-256 of the filled page and its font instead; starts no browser
//   --page <file>             the page to print (default page.html beside this file)
//   RESUME_CHANNEL=<channel>  installed browser to start (default chrome, msedge on Windows)
// Exit code: 0 the PDF is written or the key printed, 1 it is not, with the reason on one line, 2 wrong use.
import { createHash, randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { chromium } from 'playwright-core';

const usage = 'Usage: node resume/build.mjs --stats FILE --out FILE [--page FILE], or --stats FILE --key [--page FILE]';
// The data-stat marks the page must have. Each is also the name of its field in stats.json.
const marks = ['best_week_merged_prs', 'tests_on_main'];
// A Letter sheet in CSS pixels.
const sheet = { width: 816, height: 1056 };
const doesNotFit = 'the resume does not fit one page';

const firstLine = (error) => String(error?.message ?? error).split('\n')[0];

function readOptions() {
  const { values } = parseArgs({
    options: {
      stats: { type: 'string' }, out: { type: 'string' }, page: { type: 'string' }, key: { type: 'boolean' },
    },
  });
  if (!values.stats) throw new Error('--stats is missing');
  if (!values.key && !values.out) throw new Error('--out is missing');
  if (values.key && values.out !== undefined) throw new Error('--key and --out do not go together');
  return {
    key: values.key,
    stats: resolve(values.stats),
    out: values.key ? undefined : resolve(values.out),
    page: values.page ? resolve(values.page) : fileURLToPath(new URL('page.html', import.meta.url)),
  };
}

// 637 gives 600+, 1959 gives 1,900+ and 600 gives 600+.
const roundedDown = (value) => `${(Math.floor(value / 100) * 100).toLocaleString('en-US')}+`;

async function readNumbers(file) {
  const text = await readFile(file, 'utf8').catch((error) => {
    throw new Error(`${file} cannot be read (${error.code})`);
  });
  let stats;
  try {
    stats = JSON.parse(text);
  } catch {
    throw new Error(`${file} is not JSON`);
  }
  if (stats?.schema !== 3) throw new Error(`the schema of ${file} is not 3`);
  return Object.fromEntries(marks.map((name) => {
    const value = stats[name];
    if (!Number.isInteger(value) || value < 100) {
      throw new Error(`${name} in ${file} is not a whole number of at least 100`);
    }
    return [name, roundedDown(value)];
  }));
}

function checkMarks(found) {
  const unknown = found.find((name) => !marks.includes(name));
  if (unknown !== undefined) throw new Error(`the page has an unknown mark, data-stat ${JSON.stringify(unknown)}`);
  const missing = marks.find((name) => !found.includes(name));
  if (missing) throw new Error(`the page has no mark data-stat "${missing}"`);
}

async function fillMarks(page, numbers) {
  checkMarks(await page.$$eval('[data-stat]', (elements) => elements.map((element) => element.dataset.stat)));
  await page.$$eval('[data-stat]', (elements, texts) => {
    for (const element of elements) element.textContent = texts[element.dataset.stat];
  }, numbers);
}

// document.fonts.check() is no use here: it also says true when the page has no @font-face at all.
async function checkFont(page) {
  const loaded = await page.evaluate(async () => {
    await document.fonts.load('400 10px Inter').catch(() => {});
    await document.fonts.ready;
    const faces = [...document.fonts].filter(({ family }) => family.replace(/["']/g, '') === 'Inter');
    return faces.length > 0 && faces.every(({ status }) => status === 'loaded');
  });
  if (!loaded) throw new Error('the font Inter did not load');
}

// The page's outer box cuts off what is too long, so the PDF would still have one page. The limit comes from the
// sheet and not from the box's height, because a box that grows with its content would always seem to fit.
async function checkFit(page) {
  const fits = await page.evaluate((sheetHeight) => {
    const box = document.body.firstElementChild;
    const content = document.createRange();
    content.selectNodeContents(box);
    const limit = sheetHeight - parseFloat(getComputedStyle(box).paddingBottom);
    return content.getBoundingClientRect().bottom <= limit && box.scrollWidth <= box.clientWidth;
  }, sheet.height);
  if (!fits) throw new Error(doesNotFit);
}

async function printPage(file, numbers) {
  const channel = process.env.RESUME_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chrome');
  const browser = await chromium.launch({ channel, headless: true }).catch((error) => {
    throw new Error(`the browser "${channel}" did not start (${firstLine(error)}). Set RESUME_CHANNEL to an installed one`);
  });
  try {
    const context = await browser.newContext({ viewport: sheet });
    await context.route(/^https?:/i, (route) => route.abort());
    const page = await context.newPage();
    await page.emulateMedia({ media: 'print' });
    await page.goto(pathToFileURL(file).href);
    await fillMarks(page, numbers);
    await checkFont(page);
    await checkFit(page);
    return await page.pdf({ preferCSSPageSize: true, printBackground: true });
  } finally {
    await browser.close();
  }
}

async function checkPageCount(pdf) {
  // pdfjs takes over the bytes it is given, so it gets a copy.
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  try {
    const { numPages } = await task.promise;
    if (numPages !== 1) throw new Error(`${doesNotFit}: the PDF has ${numPages} pages`);
  } finally {
    await task.destroy();
  }
}

// The key of the resume these numbers give. Two prints of the same page can differ in bytes, so what goes into the
// PDF is compared instead. Line ends are made the same first: a checkout on Windows can have CRLF.
async function makeKey(file, numbers) {
  const source = (await readFile(file, 'utf8').catch((error) => {
    throw new Error(`${file} cannot be read (${error.code})`);
  })).replaceAll('\r\n', '\n');
  const found = [];
  const filled = source.replace(/(<[^<>]*\bdata-stat="([^"]*)"[^<>]*>)[^<]*(?=<\/)/g, (_, tag, name) => {
    found.push(name);
    return `${tag}${numbers[name]}`;
  });
  checkMarks(found);
  // A mark written in another way would keep its old number, and the key would not follow the new one.
  if (source.match(/data-stat/g).length !== found.length) throw new Error('the page has a data-stat mark that cannot be filled');
  const hash = createHash('sha256').update(filled);
  const fonts = [...source.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map(([, name]) => name);
  if (fonts.length === 0) throw new Error('the page names no font file for Inter');
  for (const name of fonts) {
    hash.update(await readFile(join(dirname(file), name)).catch((error) => {
      throw new Error(`the font file ${name} for Inter cannot be read (${error.code})`);
    }));
  }
  return hash.digest('hex');
}

async function replaceFile(file, bytes) {
  const temporary = join(dirname(file), `.${basename(file)}.${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, bytes);
    await rename(temporary, file);
  } catch (error) {
    throw new Error(`${file} cannot be written (${error.code})`);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function main() {
  let options;
  try {
    options = readOptions();
  } catch (error) {
    console.error(`${firstLine(error)}. ${usage}`);
    process.exitCode = 2;
    return;
  }
  try {
    const numbers = await readNumbers(options.stats);
    if (options.key) {
      console.log(await makeKey(options.page, numbers));
      return;
    }
    const pdf = await printPage(options.page, numbers);
    await checkPageCount(pdf);
    await replaceFile(options.out, pdf);
    console.log(`${options.out}: ${marks.map((name) => `${name} ${numbers[name]}`).join(', ')}`);
  } catch (error) {
    console.error(`${options.key ? 'The resume key was not made' : 'The resume was not printed'}: ${firstLine(error)}`);
    process.exitCode = 1;
  }
}

await main();
