// Does the site serve this build? Gets every file of the dist folder from the site and compares the bytes. The
// resume is different: the deploy can print its PDF anew, and two prints of the same page can differ in bytes, so
// the site's copy only has to be a PDF. It needs no browser, so it runs once per URL and try instead of once per load.
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const answerTimeout = 30_000;
const resume = '/img/Caden_Dengel_Resume.pdf';

export async function check(site, dist) {
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  const paths = entries.filter((entry) => entry.isFile())
    .map((entry) => `/${relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/')}`)
    .sort();
  const results = await Promise.all(paths.map(async (path) => {
    const difference = await compareFile(site, path, await readFile(join(dist, path)));
    return difference && `${path} ${difference}`;
  }));
  const different = results.filter(Boolean);
  if (different.length === 0) return [];
  return [`the site does not serve the deployed version: ${different[0]} (${different.length} of ${paths.length} files differ)`];
}

// Returns null when the site serves these bytes at path (for the resume: any PDF), or what it does instead.
async function compareFile(site, path, expected) {
  const address = path === '/index.html' ? '/' : path.split('/').map(encodeURIComponent).join('/');
  try {
    const response = await fetch(new URL(address, site), {
      headers: { 'cache-control': 'no-cache' },
      signal: AbortSignal.timeout(answerTimeout),
    });
    const body = Buffer.from(await response.arrayBuffer());
    if (path === resume) {
      if (response.status !== 200) return `answered ${response.status}`;
      return body.subarray(0, 4).toString('latin1') === '%PDF' ? null : 'is not a PDF';
    }
    if (!response.ok) return `answered ${response.status}`;
    return body.equals(expected) ? null : 'differs';
  } catch (error) {
    return `gave no answer (${error.cause?.message || error.message})`;
  }
}
