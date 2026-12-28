// Runs the real deploy-resume.sh from the repo root with stand-ins for aws, npm and node, so nothing is installed,
// printed or uploaded. The stand-ins write each call to a log; environment variables choose how they answer.
// Run from anywhere (Git Bash on Windows): node .github/scripts/deploy-resume.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const newKey = 'a'.repeat(64);
const oldKey = 'b'.repeat(64);
// What build.mjs prints on stdout after a print. It must not reach the job's log.
const printed = 'PRINTED-NUMBERS';

const standIns = `
aws() {
  echo "aws $*" >> "$LOG"
  case "$1 $2" in
    's3api head-object')
      case "$HEAD" in
        404) echo 'An error occurred (404) when calling the HeadObject operation: Not Found' >&2; return 254 ;;
        denied) echo 'An error occurred (AccessDenied) when calling the HeadObject operation: Forbidden' >&2; return 254 ;;
        *) echo "$HEAD" ;;
      esac ;;
    's3 cp')
      [ -s "$3" ] || { echo "no file to upload at $3" >&2; return 1; }
      [[ "$FAILS" != *upload* ]] || return 1 ;;
    'cloudfront create-invalidation') [[ "$FAILS" != *invalidation* ]] || return 1 ;;
    *) return 1 ;;
  esac
}
npm() {
  echo "npm $* in \${PWD##*/}" >> "$LOG"
  [[ "$FAILS" != *npm* ]]
}
node() {
  echo "node $*" >> "$LOG"
  case " $* " in
    *' --key '*)
      [[ "$FAILS" != *key* ]] || { echo 'The resume key was not made: a reason' >&2; return 1; }
      echo "$KEY" ;;
    *)
      [[ "$FAILS" != *print* ]] || { echo 'The resume was not printed: a reason' >&2; return 1; }
      while [ "$1" != --out ]; do shift; done
      echo '%PDF' > "$2"
      echo '${printed}' ;;
  esac
}
export -f aws npm node
exec bash .github/scripts/deploy-resume.sh
`;

// head: the live PDF's key as aws prints it ("None" for a PDF without one), 404 or denied.
// fails: the steps that fail: npm, key, print, upload, invalidation.
function deploy(t, { head, fails = '', key = newKey }) {
  const folder = mkdtempSync(join(tmpdir(), 'deploy-resume-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const log = join(folder, 'log');
  writeFileSync(log, '');
  const { status, stdout, stderr } = spawnSync('bash', ['-c', standIns], {
    cwd: root, encoding: 'utf8', env: { ...process.env, LOG: log.replaceAll('\\', '/'), HEAD: head, FAILS: fails, KEY: key },
  });
  const calls = readFileSync(log, 'utf8').trim().split('\n');
  const starting = (start) => calls.filter((call) => call.startsWith(start));
  assert.ok(!`${stdout}${stderr}`.includes(printed), 'the output of the print is in the log');
  return {
    status,
    stdout,
    stderr,
    calls,
    heads: starting('aws s3api '),
    prints: calls.filter((call) => call.startsWith('node ') && call.includes(' --out ')),
    uploads: starting('aws s3 '),
    invalidations: starting('aws cloudfront '),
    errors: `${stdout}\n${stderr}`.split(/\r?\n/).filter((line) => line.startsWith('::error::')),
  };
}

const address = 's3://cadendengel/img/Caden_Dengel_Resume.pdf';
const settings = '--content-type application/pdf --cache-control public,max-age=3600';
const invalidation = 'aws cloudfront create-invalidation --distribution-id EEFOQLPBESWP --paths /img/Caden_Dengel_Resume.pdf';
const fallbackUpload = `aws s3 cp client/public/img/Caden_Dengel_Resume.pdf ${address} ${settings}`;

function assertNewPdfUploaded({ uploads }) {
  assert.equal(uploads.length, 1);
  assert.match(uploads[0], /^aws s3 cp \S*\/resume\.pdf s3:/);
  assert.ok(uploads[0].endsWith(` ${address} --metadata resume-key=${newKey} ${settings}`), uploads[0]);
}

function assertFailed({ status, errors, stderr }, message) {
  assert.equal(status, 1, stderr);
  assert.equal(errors.length, 1, 'not one ::error:: line');
  assert.match(errors[0], message);
}

for (const [what, head] of [['another key', oldKey], ['no key', 'None'], ['no live PDF', '404']]) {
  test(`new PDF: ${what} gives one upload with the new key and one invalidation`, (t) => {
    const result = deploy(t, { head });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.errors, []);
    assertNewPdfUploaded(result);
    assert.deepEqual(result.invalidations, [invalidation]);
    assert.equal(result.calls.at(-1), invalidation);
    assert.deepEqual(result.heads, [
      'aws s3api head-object --bucket cadendengel --key img/Caden_Dengel_Resume.pdf --query Metadata."resume-key" --output text',
    ]);
    assert.ok(result.calls.includes('npm ci in resume'));
    assert.ok(result.calls.includes('node resume/build.mjs --stats client/public/stats.json --key'));
    assert.equal(result.prints.length, 1);
    assert.match(result.prints[0], /^node resume\/build\.mjs --stats client\/public\/stats\.json --out \S+$/);
  });
}

test('unchanged: the same key prints, uploads and invalidates nothing', (t) => {
  const result = deploy(t, { head: newKey });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /resume is unchanged/);
  assert.deepEqual([result.prints, result.uploads, result.invalidations, result.errors], [[], [], [], []]);
});

const failures = [
  ['a failing npm ci', { fails: 'npm' }],
  ['a refused stats.json', { fails: 'key' }],
  ['a key that is not one', { key: 'no key' }],
  ['a failing print', { fails: 'print' }],
];

for (const [what, options] of failures) {
  test(`last good: ${what} leaves the live PDF as it is`, (t) => {
    const result = deploy(t, { head: oldKey, ...options });
    assertFailed(result, /resume was not refreshed.*PDF that was live stays up/);
    assert.deepEqual([result.uploads, result.invalidations], [[], []]);
  });

  test(`fallback: ${what} with no live PDF uploads the repo's, without a key`, (t) => {
    const result = deploy(t, { head: '404', ...options });
    assertFailed(result, /resume was not refreshed.*repo's PDF is up/);
    assert.deepEqual([...result.uploads, ...result.invalidations], [fallbackUpload, invalidation]);
  });
}

test('fallback: not used when the live PDF cannot be looked up', (t) => {
  const result = deploy(t, { head: 'denied', fails: 'print' });
  assertFailed(result, /resume was not refreshed.*could not be looked up/);
  assert.match(result.stderr, /AccessDenied/);
  assert.deepEqual([result.uploads, result.invalidations], [[], []]);
});

for (const [fails, message, invalidations] of [
  ['print, upload', /No PDF is up/, []],
  ['print, invalidation', /repo's PDF is up.*invalidation failed/, [invalidation]],
]) {
  test(`fallback: one error line when these fail: ${fails}`, (t) => {
    const result = deploy(t, { head: '404', fails });
    assertFailed(result, message);
    assert.deepEqual([...result.uploads, ...result.invalidations], [fallbackUpload, ...invalidations]);
  });
}

for (const head of [oldKey, '404']) {
  test(`fallback: not used when the upload of a new one fails (live: ${head === '404' ? 'none' : 'an old one'})`, (t) => {
    const result = deploy(t, { head, fails: 'upload' });
    assertFailed(result, /resume was not refreshed.*uploading the new PDF failed/);
    assertNewPdfUploaded(result);
    assert.deepEqual(result.invalidations, []);
  });
}

test('a failed invalidation is an error that says the new file is up', (t) => {
  const result = deploy(t, { head: oldKey, fails: 'invalidation' });
  assertFailed(result, /new resume PDF is uploaded.*invalidation failed/);
  assertNewPdfUploaded(result);
});
