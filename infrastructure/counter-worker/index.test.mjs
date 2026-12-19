import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { parseCounterRoute } from './src/index.mjs';
import { READ_SQL, INCREMENT_SQL } from './src/sql.mjs';

const PAGE_LOADS = 'cadendengel-portfolio#website-page-loads';
const UNIQUE_SESSIONS = 'cadendengel-portfolio#website-unique-sessions';
const WORKER_URL = 'https://worker.test';
const COUNTER_URL = `${WORKER_URL}/api/counter/v1/cadendengel-portfolio`;

// Fake D1 binding over a Map: prepare(sql).bind(...args).first(), recording every call
const makeFakeD1 = (rows = new Map()) => {
  const calls = [];
  return {
    rows,
    calls,
    prepare: (sql) => ({
      bind: (...args) => ({
        first: async () => {
          calls.push({ sql, args });
          const [id] = args;
          if (sql === READ_SQL) {
            return rows.has(id) ? { value: rows.get(id) } : null;
          }
          if (sql === INCREMENT_SQL) {
            const value = (rows.get(id) ?? 0) + 1;
            rows.set(id, value);
            return { value };
          }
          throw new Error(`Unexpected SQL: ${sql}`);
        },
      }),
    }),
  };
};

const makeThrowingD1 = () => {
  const calls = [];
  return {
    calls,
    prepare: (sql) => ({
      bind: (...args) => ({
        first: async () => {
          calls.push({ sql, args });
          throw new Error('D1 is down');
        },
      }),
    }),
  };
};

const send = (url, env, method = 'GET') => worker.fetch(new Request(url, { method }), env);

const assertCorsHeaders = (res, origin = 'https://cadendengel.com') => {
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(res.headers.get('Access-Control-Allow-Methods'), 'GET,OPTIONS');
  assert.equal(res.headers.get('Access-Control-Allow-Headers'), 'Content-Type,Accept');
  assert.equal(res.headers.get('Vary'), 'Origin');
};

const assertJson = async (res, status, body, origin) => {
  assert.equal(res.status, status);
  assertCorsHeaders(res, origin);
  assert.equal(res.headers.get('Content-Type'), 'application/json; charset=utf-8');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await res.json(), body);
};

describe('parseCounterRoute', () => {
  test('reads a counter', () => {
    assert.deepEqual(parseCounterRoute('/v1/ns/name'), { namespace: 'ns', counterName: 'name', shouldIncrement: false });
  });

  test('reads a counter with a trailing slash', () => {
    assert.deepEqual(parseCounterRoute('/v1/ns/name/'), { namespace: 'ns', counterName: 'name', shouldIncrement: false });
  });

  test('increments a counter on /up', () => {
    assert.deepEqual(parseCounterRoute('/v1/ns/name/up'), { namespace: 'ns', counterName: 'name', shouldIncrement: true });
  });

  for (const path of ['/', '/v1', '/v1/ns', '/v2/ns/name', '/v1/ns/name/down']) {
    test(`rejects '${path}'`, () => {
      assert.equal(parseCounterRoute(path), null);
    });
  }
});

describe('fetch: reads', () => {
  test('returns the stored count without changing it', async () => {
    const d1 = makeFakeD1(new Map([[PAGE_LOADS, 41]]));
    const res = await send(`${COUNTER_URL}/website-page-loads/`, { COUNTERS: d1 });
    await assertJson(res, 200, { value: 41 });
    assert.equal(d1.rows.get(PAGE_LOADS), 41);
    assert.deepEqual(d1.calls, [{ sql: READ_SQL, args: [PAGE_LOADS] }]);
  });

  test('returns 0 for a counter with no row and inserts none', async () => {
    const d1 = makeFakeD1();
    const res = await send(`${COUNTER_URL}/website-unique-sessions/`, { COUNTERS: d1 });
    await assertJson(res, 200, { value: 0 });
    assert.equal(d1.rows.size, 0);
    assert.deepEqual(d1.calls, [{ sql: READ_SQL, args: [UNIQUE_SESSIONS] }]);
  });

  test('accepts the path without the /api/counter prefix and without a trailing slash', async () => {
    const d1 = makeFakeD1(new Map([[UNIQUE_SESSIONS, 7]]));
    const res = await send(`${WORKER_URL}/v1/cadendengel-portfolio/website-unique-sessions`, { COUNTERS: d1 });
    await assertJson(res, 200, { value: 7 });
  });

  test('answers the value as a JSON number', async () => {
    const d1 = makeFakeD1(new Map([[PAGE_LOADS, 41]]));
    const res = await send(`${COUNTER_URL}/website-page-loads/`, { COUNTERS: d1 });
    assert.equal(await res.text(), '{"value":41}');
  });
});

describe('fetch: /up', () => {
  test('increments an existing row by one and returns the new value', async () => {
    const d1 = makeFakeD1(new Map([[PAGE_LOADS, 41]]));
    const res = await send(`${COUNTER_URL}/website-page-loads/up`, { COUNTERS: d1 });
    await assertJson(res, 200, { value: 42 });
    assert.equal(d1.rows.get(PAGE_LOADS), 42);
    assert.equal(d1.calls.length, 1);
    assert.equal(d1.calls[0].sql, INCREMENT_SQL);
    assert.equal(d1.calls[0].args[0], PAGE_LOADS);
    assert.ok(!Number.isNaN(Date.parse(d1.calls[0].args[1])), 'updated_at is an ISO timestamp');
  });

  test('starts a missing row at 1, then 2', async () => {
    const d1 = makeFakeD1();
    await assertJson(await send(`${COUNTER_URL}/website-unique-sessions/up`, { COUNTERS: d1 }), 200, { value: 1 });
    await assertJson(await send(`${COUNTER_URL}/website-unique-sessions/up/`, { COUNTERS: d1 }), 200, { value: 2 });
    assert.equal(d1.rows.get(UNIQUE_SESSIONS), 2);
  });
});

describe('fetch: refused requests never call D1', () => {
  const invalidPath = { error: 'Invalid counter path' };
  const unknownCounter = { error: 'Unknown counter' };
  const notAllowed = { error: 'Method not allowed' };
  const refused = [
    ['a v2 path', `${WORKER_URL}/api/counter/v2/cadendengel-portfolio/website-page-loads/`, 'GET', 400, invalidPath],
    ['a /down path', `${COUNTER_URL}/website-page-loads/down`, 'GET', 400, invalidPath],
    ['a too-short path', COUNTER_URL, 'GET', 400, invalidPath],
    ['the bare prefix', `${WORKER_URL}/api/counter`, 'GET', 400, invalidPath],
    ['an unknown counter', `${WORKER_URL}/api/counter/v1/other/name/`, 'GET', 404, unknownCounter],
    ['an unknown counter on /up', `${WORKER_URL}/api/counter/v1/other/name/up`, 'GET', 404, unknownCounter],
    ['an unknown name in the allowed namespace', `${COUNTER_URL}/other/up`, 'GET', 404, unknownCounter],
    ['POST', `${COUNTER_URL}/website-page-loads/up`, 'POST', 405, notAllowed],
    ['PUT', `${COUNTER_URL}/website-page-loads/`, 'PUT', 405, notAllowed],
    ['DELETE', `${COUNTER_URL}/website-page-loads/`, 'DELETE', 405, notAllowed],
  ];

  for (const [label, url, method, status, body] of refused) {
    test(`${label} answers ${status}`, async () => {
      const d1 = makeFakeD1();
      await assertJson(await send(url, { COUNTERS: d1 }, method), status, body);
      assert.equal(d1.calls.length, 0);
      assert.equal(d1.rows.size, 0);
    });
  }

  test('OPTIONS answers 204 with an empty body and the CORS headers', async () => {
    const d1 = makeFakeD1();
    const res = await send(`${COUNTER_URL}/website-page-loads/up`, { COUNTERS: d1 }, 'OPTIONS');
    assert.equal(res.status, 204);
    assertCorsHeaders(res);
    assert.equal(await res.text(), '');
    assert.equal(d1.calls.length, 0);
  });
});

describe('fetch: CORS origin', () => {
  test('uses ALLOWED_ORIGIN from env when set', async () => {
    const env = { COUNTERS: makeFakeD1(), ALLOWED_ORIGIN: 'https://example.test' };
    await assertJson(await send(`${COUNTER_URL}/website-page-loads/`, env), 200, { value: 0 }, 'https://example.test');
    await assertJson(await send(`${WORKER_URL}/api/counter/v1/other/name/`, env), 404, { error: 'Unknown counter' }, 'https://example.test');
    assertCorsHeaders(await send(`${COUNTER_URL}/website-page-loads/`, env, 'OPTIONS'), 'https://example.test');
  });

  test('defaults to https://cadendengel.com when ALLOWED_ORIGIN is empty', async () => {
    const env = { COUNTERS: makeFakeD1(), ALLOWED_ORIGIN: '' };
    await assertJson(await send(`${COUNTER_URL}/website-page-loads/`, env), 200, { value: 0 });
  });
});

describe('fetch: failures', () => {
  test('answers 500 when the COUNTERS binding is missing', async () => {
    await assertJson(await send(`${COUNTER_URL}/website-page-loads/`, {}), 500, { error: 'Counter database is not configured' });
    await assertJson(await send(`${COUNTER_URL}/website-page-loads/up`, undefined), 500, { error: 'Counter database is not configured' });
  });

  test('answers 500 when a D1 read throws', async () => {
    const d1 = makeThrowingD1();
    await assertJson(await send(`${COUNTER_URL}/website-page-loads/`, { COUNTERS: d1 }), 500, { error: 'Counter service unavailable' });
    assert.equal(d1.calls.length, 1);
  });

  test('answers 500 when a D1 increment throws', async () => {
    const d1 = makeThrowingD1();
    await assertJson(await send(`${COUNTER_URL}/website-page-loads/up`, { COUNTERS: d1 }), 500, { error: 'Counter service unavailable' });
    assert.equal(d1.calls.length, 1);
  });
});

describe('SQL on real SQLite', () => {
  test('schema.sql, the increment and the read statement run on node:sqlite', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

    const increment = db.prepare(INCREMENT_SQL);
    const read = db.prepare(READ_SQL);
    const counts = [1, 2, 3].map(() => increment.get(PAGE_LOADS, new Date().toISOString()).value);
    assert.deepEqual(counts, [1, 2, 3]);

    assert.equal(read.get(PAGE_LOADS).value, 3);
    assert.equal(read.get('cadendengel-portfolio#unknown'), undefined);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM counters').get().n, 1);
    assert.equal(typeof db.prepare('SELECT updated_at FROM counters WHERE id = ?').get(PAGE_LOADS).updated_at, 'string');
    db.close();
  });
});

describe('README switch-over SQL', () => {
  // The runbook's --command "..." lines, with the placeholders a person fills in replaced by numbers
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  const commands = [...readme.matchAll(/--command "([^"]*)"/g)].map((m) => m[1]);
  const fill = (sql, values) => Object.entries(values).reduce((out, [name, n]) => out.replaceAll(name, String(n)), sql);
  const seedSql = commands.find((c) => c.includes('INSERT INTO counters'));
  const topUpSql = commands.find((c) => c.includes('UPDATE counters'));

  test('the seed and top-up statements run after schema.sql and add up to the final value', async () => {
    assert.ok(seedSql && topUpSql, 'README has a seed and a top-up --command');
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
    const value = (id) => db.prepare(READ_SQL).get(id).value;

    db.exec(fill(seedSql, { SEED_PAGE_LOADS: 100, SEED_SESSIONS: 40 }));
    assert.equal(value(PAGE_LOADS), 100);
    assert.equal(value(UNIQUE_SESSIONS), 40);

    // Visitors counted on the Worker after the swap are kept by the top-up
    db.prepare(INCREMENT_SQL).get(PAGE_LOADS, new Date().toISOString());
    db.exec(fill(topUpSql, { DIFF_PAGE_LOADS: 3, DIFF_SESSIONS: 0 }));
    assert.equal(value(PAGE_LOADS), 104);
    assert.equal(value(UNIQUE_SESSIONS), 40);

    // Seeding again on an existing row overwrites the value (ON CONFLICT ... DO UPDATE)
    db.exec(fill(seedSql, { SEED_PAGE_LOADS: 7, SEED_SESSIONS: 5 }));
    assert.equal(value(PAGE_LOADS), 7);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM counters').get().n, 2);
    assert.match(db.prepare('SELECT updated_at FROM counters WHERE id = ?').get(PAGE_LOADS).updated_at, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
    db.close();
  });

  test('no read in the runbook uses /up', () => {
    const reads = readme.split('\n').filter((line) => line.includes('curl'));
    assert.ok(reads.length >= 8);
    assert.deepEqual(reads.filter((line) => /\/up\b/.test(line)), []);
  });
});
