// Reads live-check.yml and deploy.yml as text (no YAML package) and asserts how the live check is wired up.
// Neither workflow can be run from here; only the projects.html step's script is, with a stand-in for aws.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const urls = 'https://cadendengel.com/ https://www.cadendengel.com/';

// Without comments and blank lines, so only what GitHub runs is asserted.
const read = (name) => readFileSync(new URL(`../../workflows/${name}`, import.meta.url), 'utf8')
  .split(/\r?\n/)
  .filter((line) => line.trim() !== '' && !line.trim().startsWith('#'))
  .join('\n');

const live = read('live-check.yml');
const deploy = read('deploy.yml');

// The lines under "key:" at the given indent, up to the next line indented no deeper.
function block(text, key, indent = 0) {
  const lines = text.split('\n');
  const start = lines.indexOf(`${' '.repeat(indent)}${key}:`);
  assert.notEqual(start, -1, `no ${key}: block`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.search(/\S/) <= indent);
  return (end === -1 ? rest : rest.slice(0, end)).join('\n');
}

const keys = (text, indent) => [...text.matchAll(new RegExp(`^ {${indent}}([\\w-]+):`, 'gm'))].map((match) => match[1]);
const steps = block(live, 'steps', 4).split(/^ {6}- /m).slice(1);
const stepWith = (part) => {
  const found = steps.filter((step) => step.includes(part));
  assert.equal(found.length, 1, `one step with ${part}`);
  return found[0];
};

test('it starts by hand or from another workflow, and can only read', () => {
  assert.deepEqual(keys(block(live, 'on'), 2), ['workflow_dispatch', 'workflow_call']);
  assert.equal(block(live, 'permissions').trim(), 'contents: read');
  assert.equal(live.match(/permissions:/g).length, 1);
});

test('it holds no AWS command, role, id-token or secret', () => {
  assert.doesNotMatch(live, /\baws\b|role-to-assume|id-token|secrets/i);
});

test('it is one ubuntu job named browser with 30 minutes', () => {
  const jobs = block(live, 'jobs');
  assert.deepEqual(keys(jobs, 2), ['browser']);
  assert.match(jobs, /^ {4}runs-on: ubuntu-latest$/m);
  assert.match(jobs, /^ {4}timeout-minutes: 30$/m);
});

test('it builds the site and installs the browser check before both checks, in that order', () => {
  const order = [
    'uses: actions/checkout@',
    'node-version: 22\n',
    'working-directory: client\n        run: |\n          npm ci\n          npm run build',
    'working-directory: .github/live-check\n        run: npm ci',
    'check-live.sh',
    'check.mjs',
    'actions/upload-artifact@',
  ];
  assert.equal(steps.length, order.length);
  order.forEach((part, i) => assert.ok(steps[i].includes(part), `step ${i + 1} holds ${part}`));
});

test('the title check gets both addresses', () => {
  assert.ok(stepWith('check-live.sh').split('\n').includes(`        run: bash .github/scripts/check-live.sh ${urls}`));
});

test('the browser check gets only --dist, both addresses and the page with all projects', () => {
  const lines = stepWith('check.mjs').split('\n');
  assert.ok(lines.includes(`        run: node .github/live-check/check.mjs --dist client/dist ${urls} https://cadendengel.com/projects.html`));
  assert.doesNotMatch(live, /--lists/);
  assert.doesNotMatch(live, /checks\//);
  assert.doesNotMatch(live, /^\s*env:/m);
});

test('the browser check also runs after a failed title check', () => {
  assert.match(stepWith('working-directory: .github/live-check'), /^ {8}id: install$/m);
  assert.match(stepWith('check.mjs'), /^ {8}if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success' \}\}$/m);
  assert.doesNotMatch(live, /continue-on-error/);
});

test('the screenshots are kept 14 days, only when a step failed', () => {
  const upload = stepWith('actions/upload-artifact@');
  assert.match(upload, /^ {8}if: failure\(\)$/m);
  assert.match(upload, /^ {10}path: \.github\/live-check\/screenshots$/m);
  assert.match(upload, /^ {10}retention-days: 14$/m);
  assert.match(upload, /^ {10}if-no-files-found: ignore$/m);
});

test('every deploy calls it from check-live, with the same needs, if and permissions', () => {
  assert.equal(block(deploy, 'check-live', 2), [
    '    needs: [changes, deploy, deploy-cloudfront, deploy-resume]',
    "    if: ${{ !cancelled() && (needs.deploy.result != 'skipped' || needs.deploy-cloudfront.result != 'skipped') }}",
    '    permissions:',
    '      contents: read',
    '    uses: ./.github/workflows/live-check.yml',
  ].join('\n'));
});

const page = '--cache-control "no-cache,no-store,must-revalidate" --content-type "text/html; charset=utf-8"';

test('a deploy uploads the assets, the other files, projects.html and index.html, and prunes old assets last', () => {
  const commands = [...block(deploy, 'deploy', 2).matchAll(/\baws s3 .*$/gm)].map(([command]) => command);
  const forever = '--cache-control "public,max-age=31536000,immutable"';
  assert.deepEqual(commands, [
    `aws s3 sync dist/assets s3://cadendengel/assets ${forever}`,
    'aws s3 sync dist/ s3://cadendengel/ --delete --exclude "assets/*" --exclude "index.html" --exclude "projects.html" --exclude "img/Caden_Dengel_Resume.pdf" --cache-control "public,max-age=3600"',
    `aws s3 cp dist/projects.html s3://cadendengel/projects.html ${page}`,
    'aws s3 rm s3://cadendengel/projects.html',
    `aws s3 cp dist/index.html s3://cadendengel/index.html ${page}`,
    `aws s3 sync dist/assets s3://cadendengel/assets --delete ${forever}`,
  ]);
});

const stepsOf = (job) => block(block(deploy, job, 2), 'steps', 4).split(/^ {6}- /m).slice(1).map((step) => step.trim());

test('the resume has a job of its own after the deploy job, with the same role', () => {
  const job = block(deploy, 'deploy-resume', 2);
  assert.equal(job.slice(0, job.indexOf('    steps:')), [
    '    needs: [changes, deploy]',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 10',
    '    permissions:',
    '      id-token: write',
    '      contents: read',
    '',
  ].join('\n'));
  assert.doesNotMatch(job, /^\s*(- )?(if|continue-on-error):/m);

  const [checkout, node, credentials, script, ...more] = stepsOf('deploy-resume');
  assert.deepEqual(more, []);
  assert.match(checkout, /uses: actions\/checkout@/);
  assert.match(node, /uses: actions\/setup-node@/);
  assert.match(node, /^ {10}node-version: 22$/m);
  assert.match(credentials, /uses: aws-actions\/configure-aws-credentials@/);
  assert.ok(stepsOf('deploy').includes(credentials), 'the credentials step is not that of the deploy job');
  assert.match(script, /^ {8}run: bash \.github\/scripts\/deploy-resume\.sh$/m);
});

test('the site does not wait for the resume, and the deploy job does nothing with it but leave it out', () => {
  assert.match(block(deploy, 'deploy', 2), /^ {4}needs: changes$/m);
  assert.match(block(deploy, 'deploy-cloudfront', 2), /^ {4}needs: \[changes, deploy\]$/m);
  const lines = block(deploy, 'deploy', 2).split('\n').filter((line) => /resume/i.test(line));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /aws s3 sync dist\/ .*--exclude "img\/Caden_Dengel_Resume\.pdf"/);
});

test('a change to the resume or its script deploys the site too', () => {
  const [, site] = deploy.match(/^ {12}site:\n((?: {14}- .*\n)+)/m);
  assert.deepEqual(site.trim().split(/\n\s*/), [
    "- 'client/**'", "- 'resume/**'", "- '.github/scripts/deploy-resume.sh'", "- '.github/workflows/deploy.yml'",
  ]);
});

test('nothing deletes the live resume', () => {
  const script = readFileSync(new URL('../../scripts/deploy-resume.sh', import.meta.url), 'utf8');
  assert.doesNotMatch(script, /s3 (rm|mv|sync)|delete-object|--delete/);
  assert.deepEqual(deploy.match(/aws s3 rm .*/g), ['aws s3 rm s3://cadendengel/projects.html']);
});

// The commands the projects.html step gives aws, in a client/ folder that holds only the given files.
function projectsStep(t, files) {
  const [step] = block(deploy, 'deploy', 2).split(/^ {6}- /m).filter((part) => part.includes('dist/projects.html'));
  const script = step.split('run: |\n')[1].replace(/^ {10}/gm, '');
  const client = mkdtempSync(join(tmpdir(), 'deploy-step-'));
  t.after(() => rmSync(client, { recursive: true, force: true }));
  files.forEach((name) => writeFileSync(join(client, name), ''));
  const { status, stdout, stderr } = spawnSync('bash', ['-e'], {
    cwd: client, encoding: 'utf8', input: `aws() { echo "aws $*"; }\n${script}`,
  });
  assert.equal(status, 0, stderr);
  return stdout.trim().split('\n');
}

test('a deploy of a client/ with projects.html uploads the page, even if the build lost it', (t) => {
  // aws itself then fails on the missing file, which stops the deploy.
  assert.deepEqual(projectsStep(t, ['projects.html']),
    [`aws s3 cp dist/projects.html s3://cadendengel/projects.html ${page.replaceAll('"', '')}`]);
});

test('a rollback to a client/ from before projects.html removes the live page instead of failing', (t) => {
  assert.deepEqual(projectsStep(t, ['index.html']), ['aws s3 rm s3://cadendengel/projects.html']);
});
