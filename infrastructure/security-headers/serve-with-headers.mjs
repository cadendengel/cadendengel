// Serves client/dist on 127.0.0.1 with the security headers from ../cloudfront/template.yaml, so QA can check
// the exact CSP that ships without touching AWS.
//   node infrastructure/security-headers/serve-with-headers.mjs --port $FACTORY_PORT
// Node 22 built-ins only. Run `npm run build` in client first.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const templatePath = fileURLToPath(new URL('../cloudfront/template.yaml', import.meta.url));
const distRoot = resolve(fileURLToPath(new URL('../../client/dist/', import.meta.url)));

function fail(message) {
  console.error(`serve-with-headers: ${message}`);
  process.exit(1);
}

const { values: args } = parseArgs({ options: { port: { type: 'string' } } });
const port = Number(args.port ?? process.env.FACTORY_PORT);
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  fail('give a port with --port <n> or FACTORY_PORT');
}

let lines;
try {
  lines = (await readFile(templatePath, 'utf8')).replace(/\r/g, '').split('\n');
} catch (error) {
  fail(`cannot read ${templatePath}: ${error.message}`);
}

// The lines indented under a `Key:` line that has no inline value (a block mapping).
function block(key) {
  const start = lines.findIndex((line) => new RegExp(`^\\s*${key}:\\s*$`).test(line));
  if (start === -1) fail(`template.yaml has no ${key}`);
  const indent = lines[start].match(/^\s*/)[0].length;
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (line.match(/^\s*/)[0].length <= indent) break;
    body.push(line);
  }
  return body;
}

// The scalar value of `key` inside a block, quotes removed.
function value(body, outer, key) {
  for (const line of body) {
    const match = line.match(new RegExp(`^\\s*${key}:\\s*(.+?)\\s*$`));
    if (match) return match[1].replace(/^(["'])(.*)\1$/, '$2');
  }
  fail(`template.yaml has no ${outer}.${key}`);
}

function bool(body, outer, key) {
  const text = value(body, outer, key).toLowerCase();
  if (text !== 'true' && text !== 'false') fail(`template.yaml ${outer}.${key} is not true or false`);
  return text === 'true';
}

const hsts = block('StrictTransportSecurity');
const xss = block('XSSProtection');
block('ContentTypeOptions');
const securityHeaders = {
  'strict-transport-security': `max-age=${value(hsts, 'StrictTransportSecurity', 'AccessControlMaxAgeSec')}`
    + (bool(hsts, 'StrictTransportSecurity', 'IncludeSubdomains') ? '; includeSubDomains' : '')
    + (bool(hsts, 'StrictTransportSecurity', 'Preload') ? '; preload' : ''),
  'x-content-type-options': 'nosniff',
  'x-frame-options': value(block('FrameOptions'), 'FrameOptions', 'FrameOption'),
  'referrer-policy': value(block('ReferrerPolicy'), 'ReferrerPolicy', 'ReferrerPolicy'),
  'x-xss-protection': !bool(xss, 'XSSProtection', 'Protection') ? '0'
    : bool(xss, 'XSSProtection', 'ModeBlock') ? '1; mode=block' : '1',
  'content-security-policy': value(block('ContentSecurityPolicy'), 'ContentSecurityPolicy', 'ContentSecurityPolicy'),
};

try {
  await stat(join(distRoot, 'index.html'));
} catch {
  fail(`${join(distRoot, 'index.html')} is missing: run npm run build in client first`);
}

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

async function readFileIfExists(path) {
  try {
    if (!(await stat(path)).isFile()) return null;
    return await readFile(path);
  } catch {
    return null;
  }
}

function send(res, status, type, body) {
  res.writeHead(status, { ...securityHeaders, 'content-type': type, 'content-length': body.length });
  res.end(body);
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('allow', 'GET, HEAD');
    return send(res, 405, 'text/plain; charset=utf-8', Buffer.from('Method Not Allowed\n'));
  }

  let pathname;
  try {
    pathname = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return send(res, 400, 'text/plain; charset=utf-8', Buffer.from('Bad Request\n'));
  }

  // The live /api/counter/* behavior goes to the counter Worker; locally it is absent, so the page shows its fallback.
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return send(res, 404, 'application/json; charset=utf-8', Buffer.from('{"message":"Not Found"}\n'));
  }

  const filePath = resolve(distRoot, `.${pathname}`);
  if (filePath !== distRoot && !filePath.startsWith(distRoot + sep)) {
    return send(res, 404, 'text/plain; charset=utf-8', Buffer.from('Not Found\n'));
  }

  const file = await readFileIfExists(filePath);
  if (file) {
    return send(res, 200, contentTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream', file);
  }
  if (extname(pathname) === '') {
    return send(res, 200, contentTypes['.html'], await readFile(join(distRoot, 'index.html')));
  }
  return send(res, 404, 'text/plain; charset=utf-8', Buffer.from('Not Found\n'));
});

server.listen(port, '127.0.0.1', () => {
  console.log(`serve-with-headers: http://127.0.0.1:${port}/ serving ${distRoot}`);
  for (const [name, headerValue] of Object.entries(securityHeaders)) console.log(`  ${name}: ${headerValue}`);
});
