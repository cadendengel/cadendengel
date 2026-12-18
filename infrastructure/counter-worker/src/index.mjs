// Cloudflare Worker that serves the site's visit counters from a D1 table, with the same API as the
// Lambda in infrastructure/counter-proxy/index.mjs.
const DEFAULT_ALLOWED_ORIGIN = 'https://cadendengel.com';
const API_PREFIX = '/api/counter';
// Only these counters may be read or incremented, so the table can't be filled with arbitrary keys
const ALLOWED_COUNTERS = new Set([
  'cadendengel-portfolio#website-page-loads',
  'cadendengel-portfolio#website-unique-sessions',
]);

export const READ_SQL = 'SELECT value FROM counters WHERE id = ?';
// One statement, so concurrent increments can't lose a count
export const INCREMENT_SQL =
  'INSERT INTO counters (id, value, updated_at) VALUES (?, 1, ?) ON CONFLICT(id) DO UPDATE SET value = value + 1, updated_at = excluded.updated_at RETURNING value';

const buildCorsHeaders = (env) => {
  const allowedOrigin = env?.ALLOWED_ORIGIN || DEFAULT_ALLOWED_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Accept',
    'Vary': 'Origin',
  };
};

const stripApiPrefix = (pathValue) => {
  if (!pathValue) return '/';
  if (!pathValue.startsWith(API_PREFIX)) return pathValue.startsWith('/') ? pathValue : `/${pathValue}`;
  const stripped = pathValue.slice(API_PREFIX.length);
  return stripped ? stripped : '/';
};

export const parseCounterRoute = (counterPath) => {
  const parts = counterPath.split('/').filter(Boolean);
  if (parts.length < 3 || parts[0] !== 'v1') {
    return null;
  }

  const [, namespace, counterName, action] = parts;
  const shouldIncrement = action === 'up';

  if (!namespace || !counterName || (action && action !== 'up')) {
    return null;
  }

  return {
    namespace,
    counterName,
    shouldIncrement,
  };
};

const makeCounterKey = (namespace, counterName) => `${namespace}#${counterName}`;

const makeJsonResponse = (status, payload, env) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...buildCorsHeaders(env),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });

const fetch = async (request, env) => {
  if (request.method === 'OPTIONS') {
    // A 204 can't carry a body, so pass null rather than ''
    return new Response(null, { status: 204, headers: buildCorsHeaders(env) });
  }

  if (request.method !== 'GET') {
    return makeJsonResponse(405, { error: 'Method not allowed' }, env);
  }

  if (!env?.COUNTERS) {
    return makeJsonResponse(500, { error: 'Counter database is not configured' }, env);
  }

  const counterPath = stripApiPrefix(new URL(request.url).pathname);
  const route = parseCounterRoute(counterPath);

  if (!route) {
    return makeJsonResponse(400, { error: 'Invalid counter path' }, env);
  }

  const counterId = makeCounterKey(route.namespace, route.counterName);

  if (!ALLOWED_COUNTERS.has(counterId)) {
    return makeJsonResponse(404, { error: 'Unknown counter' }, env);
  }

  try {
    if (route.shouldIncrement) {
      const row = await env.COUNTERS.prepare(INCREMENT_SQL).bind(counterId, new Date().toISOString()).first();
      return makeJsonResponse(200, { value: Number(row?.value ?? 0) }, env);
    }

    const row = await env.COUNTERS.prepare(READ_SQL).bind(counterId).first();
    return makeJsonResponse(200, { value: Number(row?.value ?? 0) }, env);
  } catch {
    return makeJsonResponse(500, { error: 'Counter service unavailable' }, env);
  }
};

export default { fetch };
