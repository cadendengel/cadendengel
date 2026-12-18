// Checks that the FunctionCode literal block in template.yaml is exactly www-redirect.js, the tested
// source, so the function the stack deploys is the one www-redirect.test.mjs tests.
// Run from anywhere: node infrastructure/cloudfront/template.test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const templateName = 'infrastructure/cloudfront/template.yaml';
const sourceName = 'infrastructure/cloudfront/www-redirect.js';

const read = (name) =>
  readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

function fail(message) {
  console.error(`template.test: ${message}`);
  process.exit(1);
}

// YAML counts only plain spaces (U+0020) as indentation, never tabs or other Unicode spaces,
// and a literal block takes its indent from its first non-blank line. Do the same here, so a
// tab or non-breaking space in the indent shows up as content and fails the comparison.
const spaces = (line) => line.match(/^ */)[0].length;
const isBlank = (line) => /^ *$/.test(line);
const isComment = (line) => /^ *#/.test(line);

// The lines after `start` up to the next non-blank, non-comment line indented `parentIndent` or less.
function childLines(lines, start, parentIndent) {
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!isBlank(line) && !isComment(line) && spaces(line) <= parentIndent) break;
    body.push(i);
  }
  return body;
}

// The one line in `indexes` that is exactly `key:` (plus `suffix`) at `indent` spaces.
function findKey(lines, indexes, indent, key, suffix, where) {
  const pattern = new RegExp(`^ {${indent}}${key}:${suffix}$`);
  const found = indexes.filter((i) => pattern.test(lines[i]));
  if (found.length !== 1) {
    fail(`${templateName} needs exactly one "${key}:" ${where}, found ${found.length}`);
  }
  return found[0];
}

// Returns the code CloudFormation would deploy: Resources > WwwRedirectFunction > Properties >
// FunctionCode, found by its place in the template, never by the first "FunctionCode: |" in the file,
// so a copy of the code elsewhere (in Metadata, say) cannot stand in for the real block.
function deployedFunctionCode(text) {
  const lines = text.split('\n');
  const all = lines.map((_, i) => i);
  const resources = findKey(lines, all, 0, 'Resources', ' *', 'at the top level');
  const resource = findKey(
    lines,
    childLines(lines, resources, 0),
    2,
    'WwwRedirectFunction',
    ' *',
    'under Resources',
  );
  const properties = findKey(
    lines,
    childLines(lines, resource, 2),
    4,
    'Properties',
    ' *',
    'under WwwRedirectFunction',
  );
  const propertyLines = childLines(lines, properties, 4);

  // Every property must be a plain block-style key CloudFormation knows, so no quoted, escaped or
  // flow-style key can define FunctionCode a second time.
  const allowed = ['Name', 'AutoPublish', 'FunctionConfig', 'FunctionCode', 'FunctionMetadata'];
  for (const i of propertyLines) {
    const line = lines[i];
    if (isBlank(line) || isComment(line) || spaces(line) > 6) continue;
    const key = line.match(/^ {6}([A-Za-z]+):( |$)/);
    if (spaces(line) !== 6 || !key || !allowed.includes(key[1])) {
      fail(`unexpected line in WwwRedirectFunction's Properties in ${templateName}: ${JSON.stringify(line)}`);
    }
  }
  const start = findKey(
    lines,
    propertyLines,
    6,
    'FunctionCode',
    ' *\\| *',
    'literal block ("FunctionCode: |") under WwwRedirectFunction\'s Properties',
  );

  const keyIndent = spaces(lines[start]);
  const first = lines.slice(start + 1).find((line) => !isBlank(line));
  const indent = first === undefined ? 0 : spaces(first);
  if (indent <= keyIndent) fail(`the FunctionCode block in ${templateName} is empty or not indented`);

  // The block is every following line that is blank or indented at least as far as its first line.
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (!isBlank(line) && spaces(line) < indent) break;
    body.push(line);
  }
  return body
    .map((line) => line.slice(indent))
    .join('\n')
    .replace(/\n+$/, '');
}

const template = read('./template.yaml');
const inline = deployedFunctionCode(template);
const source = read('./www-redirect.js').replace(/\n+$/, '');

if (inline !== source) {
  const a = inline.split('\n');
  const b = source.split('\n');
  let n = 0;
  while (n < Math.max(a.length, b.length) && a[n] === b[n]) n += 1;
  fail(
    `FunctionCode in ${templateName} differs from ${sourceName} at line ${n + 1} of the code:\n` +
      `  template.yaml:   ${JSON.stringify(a[n] ?? '(end)')}\n` +
      `  www-redirect.js: ${JSON.stringify(b[n] ?? '(end)')}\n` +
      `Copy ${sourceName} into the FunctionCode block (indented 8 spaces).`,
  );
}

// Self-check: an exact copy of the code in the resource's Metadata must not hide a changed real
// block. Build such a decoy template in memory and make sure the check reads the real block.
const copy = source
  .split('\n')
  .map((line) => (line ? `        ${line}` : ''))
  .join('\n');
const withCopy = template.replace(
  /^( {4}Condition: ManageSiteSettingsOn\n)( {4}Properties:\n {6}Name: cadendengel-www-to-apex)/m,
  `$1    Metadata:\n      FunctionCode: |\n${copy}\n$2`,
);
// Change the last (real) block's redirect target, leaving the Metadata copy exact.
const target = "'https://cadendengel.com' + request.uri";
const at = withCopy.lastIndexOf(target);
const decoy = `${withCopy.slice(0, at)}'https://cadendengel.co' + request.uri${withCopy.slice(at + target.length)}`;
if (withCopy === template || at === -1 || deployedFunctionCode(decoy) === source) {
  fail('self-check failed: a FunctionCode copy in Metadata could hide a changed Properties.FunctionCode');
}

console.log(`ok - FunctionCode in ${templateName} matches ${sourceName}`);
