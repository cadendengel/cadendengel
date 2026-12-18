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

const lines = read('./template.yaml').split('\n');
const start = lines.findIndex((line) => /^ *FunctionCode: *\| *$/.test(line));
if (start === -1) fail(`${templateName} has no "FunctionCode: |" literal block`);

// YAML counts only plain spaces (U+0020) as indentation, never tabs or other Unicode spaces,
// and a literal block takes its indent from its first non-blank line. Do the same here, so a
// tab or non-breaking space in the indent shows up as content and fails the comparison.
const spaces = (line) => line.match(/^ */)[0].length;
const isBlank = (line) => /^ *$/.test(line);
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
const inline = body
  .map((line) => line.slice(indent))
  .join('\n')
  .replace(/\n+$/, '');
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
console.log(`ok - FunctionCode in ${templateName} matches ${sourceName}`);
