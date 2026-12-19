// Checks that the FunctionCode literal block in template.yaml is exactly www-redirect.js, the tested
// source, so the function the stack deploys is the one www-redirect.test.mjs tests.
// Run from anywhere: node infrastructure/cloudfront/template.test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const templateName = 'infrastructure/cloudfront/template.yaml';
const sourceName = 'infrastructure/cloudfront/www-redirect.js';

const read = (name) => readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8');

function fail(message) {
  console.error(`template.test: ${message}\n(comparing ${templateName} with ${sourceName})`);
  process.exit(1);
}

// Node 22 has no YAML parser, so this reads the whole template with a strict reader for the small
// YAML subset the template is written in: block mappings and sequences, alphanumeric keys, one-line
// plain, quoted and [flow] values, CloudFormation !tags, | and > block scalars, and comments.
// Anything outside that subset (a quoted value running over several lines, a plain value continued on
// the next line, anchors, aliases, merge keys, duplicate keys, tabs, odd line breaks, a stray indent)
// is rejected rather than guessed at, so the value read here is the value any YAML parser reads.
class TemplateError extends Error {}

function parseTemplate(text) {
  const err = (line, message) => {
    throw new TemplateError(`${templateName} line ${line + 1}: ${message}`);
  };
  // YAML also breaks lines at a lone CR, NEL, LS and PS; allow only LF and CRLF.
  const body = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const bad = body.search(/[\x00-\x08\x0b-\x1f\x7f\x85\u2028\u2029\uFEFF]/u);
  if (bad !== -1) {
    err(body.slice(0, bad).split('\n').length - 1, `unexpected control or line-break character U+${body.codePointAt(bad).toString(16).toUpperCase().padStart(4, '0')}`);
  }
  const lines = body.split('\n');
  const spaces = (line) => line.match(/^ */)[0].length;
  const isBlank = (line) => /^ *$/.test(line);
  const isComment = (line) => /^ *#/.test(line);

  let pos = 0; // next line to read
  let pending = null; // { line, col }: the rest of a "- " line, read as if it started at col

  // The next line that holds content, as { line, indent, text }, or null at the end.
  function peek() {
    if (pending) return { line: pending.line, indent: pending.col, text: lines[pending.line].slice(pending.col) };
    while (pos < lines.length && (isBlank(lines[pos]) || isComment(lines[pos]))) pos += 1;
    if (pos >= lines.length) return null;
    const line = lines[pos];
    if (line.includes('\t')) err(pos, 'tab character outside a block scalar');
    return { line: pos, indent: spaces(line), text: line.slice(spaces(line)) };
  }
  function consume(p) {
    if (pending) pending = null;
    pos = p.line + 1;
  }

  // One-line values: plain, 'single', "double", [flow, sequences] and !Tag value, then an optional comment.
  function inlineValue(lineNo, src) {
    let i = 0;
    const flowPlain = /^[^\s\-?:,[\]{}#&*!|>'"%@`][^,[\]{}#]*/;
    const value = (inFlow) => {
      if (src[i] === '!') {
        const tag = src.slice(i).match(/^!([A-Za-z]+)(?: +|$)/);
        if (!tag) err(lineNo, `unsupported tag in ${JSON.stringify(src)}`);
        i += tag[0].length;
        return { tag: tag[1], value: value(inFlow) };
      }
      if (src[i] === '[') {
        i += 1;
        const items = [];
        while (src[i] === ' ') i += 1;
        if (src[i] === ']') {
          i += 1;
          return items;
        }
        for (;;) {
          items.push(value(true));
          while (src[i] === ' ') i += 1;
          if (src[i] === ']') {
            i += 1;
            return items;
          }
          if (src[i] !== ',') err(lineNo, `unreadable flow sequence in ${JSON.stringify(src)}`);
          i += 1;
          while (src[i] === ' ') i += 1;
        }
      }
      if (src[i] === '"') {
        const m = src.slice(i).match(/^"([^"\\]*)"/);
        if (!m) err(lineNo, 'a double-quoted value must close on the same line and use no backslash escapes');
        i += m[0].length;
        return m[1];
      }
      if (src[i] === "'") {
        const m = src.slice(i).match(/^'((?:[^']|'')*)'/);
        if (!m) err(lineNo, 'a single-quoted value must close on the same line');
        i += m[0].length;
        return m[1].replace(/''/g, "'");
      }
      if (inFlow) {
        const m = src.slice(i).match(flowPlain);
        if (!m || /: |:$/.test(m[0].trimEnd())) err(lineNo, `unsupported flow value in ${JSON.stringify(src)}`);
        i += m[0].length;
        return m[0].trimEnd();
      }
      // A block plain value runs to the end of the line or a " #" comment.
      const rest = src.slice(i);
      const end = rest.search(/ #/);
      const plain = (end === -1 ? rest : rest.slice(0, end)).trimEnd();
      if (!/^[^\s\-?:,[\]{}#&*!|>'"%@`]/.test(plain) && !/^-[^\s]/.test(plain)) {
        err(lineNo, `unsupported value ${JSON.stringify(rest)}`);
      }
      if (/: |:$/.test(plain)) err(lineNo, `a plain value may not contain ": " (${JSON.stringify(rest)})`);
      i += end === -1 ? rest.length : end;
      return plain;
    };
    const result = value(false);
    if (!/^ *(?: #.*)?$/.test(src.slice(i))) err(lineNo, `unexpected text after the value: ${JSON.stringify(src.slice(i))}`);
    return result;
  }

  // A | or > block scalar after the key on line keyLine; its content is indented past parentIndent.
  function blockScalar(keyLine, parentIndent, style, chomp) {
    let end = keyLine + 1;
    if (end < lines.length && isBlank(lines[end])) err(end, 'a block scalar may not start with a blank line');
    const indent = end < lines.length ? spaces(lines[end]) : 0;
    if (indent <= parentIndent) err(keyLine, 'the block scalar is empty or not indented');
    const content = [];
    for (; end < lines.length; end += 1) {
      const line = lines[end];
      if (isBlank(line)) {
        content.push(line.length > indent ? line.slice(indent) : '');
        continue;
      }
      if (spaces(line) < indent) break;
      content.push(line.slice(indent));
    }
    pos = end;
    let textValue;
    if (style === '|') {
      textValue = content.join('\n');
    } else {
      textValue = '';
      content.forEach((line, n) => {
        if (n === 0) textValue = line;
        else if (line === '' || content[n - 1] === '' || /^ /.test(line) || /^ /.test(content[n - 1])) textValue += `\n${line}`;
        else textValue += ` ${line}`;
      });
    }
    const trimmed = textValue.replace(/\n+$/, '');
    if (chomp === '-') return { style, text: trimmed };
    if (chomp === '+') return { style, text: `${textValue}\n` };
    return { style, text: trimmed === '' ? '' : `${trimmed}\n` };
  }

  // The value after "key:" (or after "- " with nothing else on the line).
  function valueAfter(p, rest, parentIndent) {
    const block = rest.match(/^ +([|>])([-+]?)$/);
    if (block) return blockScalar(p.line, parentIndent, block[1], block[2]);
    const tagOnly = rest.match(/^ +!([A-Za-z]+) *(?: #.*)?$/);
    if (tagOnly || /^ *(?: #.*)?$/.test(rest)) {
      const next = peek();
      const value = next && next.indent > parentIndent ? node(next.indent) : null;
      return tagOnly ? { tag: tagOnly[1], value } : value;
    }
    if (!/^ /.test(rest)) err(p.line, 'a key must be followed by ": " or end the line');
    return inlineValue(p.line, rest.trimStart());
  }

  function mapping(indent) {
    const map = new Map();
    for (let p = peek(); p && p.indent >= indent; p = peek()) {
      if (p.indent > indent) err(p.line, 'unexpected indentation (a value continued on a new line?)');
      const key = p.text.match(/^([A-Za-z][A-Za-z0-9]*):(.*)$/);
      if (!key) err(p.line, `expected a "Key:" line at indent ${indent}, found ${JSON.stringify(p.text)}`);
      if (map.has(key[1])) err(p.line, `duplicate key ${key[1]}`);
      consume(p);
      map.set(key[1], valueAfter(p, key[2], indent));
    }
    return map;
  }

  function sequence(indent) {
    const items = [];
    for (let p = peek(); p && p.indent >= indent; p = peek()) {
      if (p.indent > indent) err(p.line, 'unexpected indentation (a value continued on a new line?)');
      const item = p.text.match(/^-( +)(.*)$|^-$/);
      if (!item) err(p.line, `expected a "- " line at indent ${indent}, found ${JSON.stringify(p.text)}`);
      if (item[2] === undefined || item[2] === '' || /^#/.test(item[2])) {
        consume(p);
        const next = peek();
        items.push(next && next.indent > indent ? node(next.indent) : null);
      } else if (/^-( |$)|^[A-Za-z][A-Za-z0-9]*:( |$)/.test(item[2])) {
        pending = { line: p.line, col: indent + 1 + item[1].length };
        items.push(node(pending.col));
      } else {
        consume(p);
        items.push(inlineValue(p.line, item[2]));
      }
    }
    return items;
  }

  function node(indent) {
    const p = peek();
    return /^-( |$)/.test(p.text) ? sequence(indent) : mapping(indent);
  }

  const first = peek();
  if (!first || first.indent !== 0) err(first ? first.line : 0, 'the template must start with a top-level key');
  const root = mapping(0);
  const left = peek();
  if (left) err(left.line, 'unexpected indentation (a value continued on a new line?)');
  return root;
}

// The code CloudFormation deploys: Resources > WwwRedirectFunction > Properties > FunctionCode.
function deployedFunctionCode(text) {
  const get = (map, key, where) => {
    if (!(map instanceof Map) || !map.has(key)) throw new TemplateError(`${templateName} has no ${where}`);
    return map.get(key);
  };
  const resource = get(get(parseTemplate(text), 'Resources', 'Resources'), 'WwwRedirectFunction', 'Resources.WwwRedirectFunction');
  const code = get(get(resource, 'Properties', 'WwwRedirectFunction.Properties'), 'FunctionCode', 'WwwRedirectFunction.Properties.FunctionCode');
  if (!code || code.style !== '|') {
    throw new TemplateError(`WwwRedirectFunction.Properties.FunctionCode in ${templateName} must be a "FunctionCode: |" literal block`);
  }
  return code.text;
}

const normalise = (text) => text.replace(/\r\n/g, '\n').replace(/\n+$/, '');
const template = read('./template.yaml');
const source = normalise(read('./www-redirect.js'));

let inline;
try {
  inline = normalise(deployedFunctionCode(template));
} catch (error) {
  if (!(error instanceof TemplateError)) throw error;
  fail(error.message);
}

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

// Self-check: a copy of the code elsewhere in the resource must never hide a changed real block,
// whether the copy sits in a block scalar (read correctly, so the change shows) or in a quoted value
// running over several lines with the real key hidden behind a comment (rejected outright).
function changeRealTarget(text) {
  const target = "'https://cadendengel.com' + request.uri";
  const at = text.lastIndexOf(target);
  if (at === -1) return text;
  return `${text.slice(0, at)}'https://cadendengel.co' + request.uri${text.slice(at + target.length)}`;
}
const lf = template.replace(/\r\n/g, '\n');
const resourceBody = lf.match(/^ {2}WwwRedirectFunction:\n((?: {4}.*\n|\n)+?)(?=\n {2}#| {2}[A-Za-z])/m)?.[1] ?? '';
const decoys = [
  lf.replace(
    /^( {4}Condition: ManageSiteSettingsOn\n)( {4}Properties:\n)/m,
    `$1    Metadata:\n      FunctionCode: |\n${source.split('\n').map((l) => (l ? `        ${l}` : '')).join('\n')}\n$2`,
  ),
  lf.replace(
    /^( {2}WwwRedirectFunction:\n)((?: {4}.*\n)*?) {4}Properties:\n/m,
    `$1    Metadata:\n      Note: "\n${resourceBody}    "\n$2    Properties: # deployed\n`,
  ),
];
for (const [n, withCopy] of decoys.entries()) {
  const decoy = changeRealTarget(withCopy);
  let read;
  try {
    read = normalise(deployedFunctionCode(decoy));
  } catch (error) {
    if (!(error instanceof TemplateError)) throw error;
    continue;
  }
  if (withCopy === lf || decoy === withCopy || read === source) {
    fail(`self-check ${n + 1} failed: a copy of the code could hide a changed WwwRedirectFunction.Properties.FunctionCode`);
  }
}

console.log(`ok - FunctionCode in ${templateName} matches ${sourceName}`);
