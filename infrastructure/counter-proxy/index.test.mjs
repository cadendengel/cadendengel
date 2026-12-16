import { test, describe, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';

// TABLE_NAME is read when index.mjs loads, so set it before importing the module
process.env.COUNTER_TABLE_NAME = 'test-table';
const { handler, parseCounterRoute } = await import('./index.mjs');

const COUNTER_PATH = '/api/counter/v1/cadendengel-portfolio';

const getEvent = (rawPath) => ({ rawPath, requestContext: { http: { method: 'GET' } } });
const methodEvent = (method) => ({ requestContext: { http: { method } } });
const mockSend = (implementation) => mock.method(DynamoDBDocumentClient.prototype, 'send', implementation);

afterEach(() => mock.restoreAll());

describe('parseCounterRoute', () => {
  test('reads a counter', () => {
    assert.deepEqual(parseCounterRoute('/v1/ns/name'), {
      namespace: 'ns',
      counterName: 'name',
      shouldIncrement: false,
    });
  });

  test('increments a counter on /up', () => {
    assert.deepEqual(parseCounterRoute('/v1/ns/name/up'), {
      namespace: 'ns',
      counterName: 'name',
      shouldIncrement: true,
    });
  });

  test('reads a counter with a trailing slash', () => {
    assert.deepEqual(parseCounterRoute('/v1/ns/name/'), {
      namespace: 'ns',
      counterName: 'name',
      shouldIncrement: false,
    });
  });

  for (const path of ['/v2/ns/name', '/v1/ns', '/', '', '/v1/ns/name/down']) {
    test(`rejects '${path}'`, () => {
      assert.equal(parseCounterRoute(path), null);
    });
  }
});

describe('handler', () => {
  test('answers OPTIONS with 204 and CORS headers', async () => {
    const response = await handler(methodEvent('OPTIONS'));
    assert.equal(response.statusCode, 204);
    assert.equal(response.headers['Access-Control-Allow-Origin'], 'https://cadendengel.com');
    assert.equal(response.body, '');
  });

  test('rejects POST with 405', async () => {
    const response = await handler(methodEvent('POST'));
    assert.equal(response.statusCode, 405);
    assert.deepEqual(JSON.parse(response.body), { error: 'Method not allowed' });
  });

  test('reads a counter with a GetCommand', async () => {
    const send = mockSend(async () => ({ Item: { value: 41 } }));
    const response = await handler(getEvent(`${COUNTER_PATH}/website-page-loads/`));

    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { value: 41 });
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.equal(send.mock.callCount(), 1);
    const command = send.mock.calls[0].arguments[0];
    assert.ok(command instanceof GetCommand);
    assert.equal(command.input.TableName, 'test-table');
    assert.deepEqual(command.input.Key, { counterId: 'cadendengel-portfolio#website-page-loads' });
  });

  test('increments a counter with an UpdateCommand', async () => {
    const send = mockSend(async () => ({ Attributes: { value: 7 } }));
    const response = await handler(getEvent(`${COUNTER_PATH}/website-unique-sessions/up`));

    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { value: 7 });
    assert.equal(send.mock.callCount(), 1);
    const command = send.mock.calls[0].arguments[0];
    assert.ok(command instanceof UpdateCommand);
    assert.deepEqual(command.input.Key, { counterId: 'cadendengel-portfolio#website-unique-sessions' });
  });

  test('returns 0 for a counter with no stored item', async () => {
    mockSend(async () => ({}));
    const response = await handler(getEvent(`${COUNTER_PATH}/website-page-loads/`));

    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { value: 0 });
  });

  test('rejects an unknown counter with 404 without calling DynamoDB', async () => {
    const send = mockSend(async () => ({}));
    const response = await handler(getEvent(`${COUNTER_PATH}/other-counter`));

    assert.equal(response.statusCode, 404);
    assert.deepEqual(JSON.parse(response.body), { error: 'Unknown counter' });
    assert.equal(send.mock.callCount(), 0);
  });

  test('rejects an invalid path with 400 without calling DynamoDB', async () => {
    const send = mockSend(async () => ({}));
    const response = await handler(getEvent('/api/counter/v2/x/y'));

    assert.equal(response.statusCode, 400);
    assert.deepEqual(JSON.parse(response.body), { error: 'Invalid counter path' });
    assert.equal(send.mock.callCount(), 0);
  });

  test('returns 500 when DynamoDB fails', async () => {
    mockSend(async () => {
      throw new Error('DynamoDB is down');
    });
    const response = await handler(getEvent(`${COUNTER_PATH}/website-page-loads/`));

    assert.equal(response.statusCode, 500);
    assert.deepEqual(JSON.parse(response.body), { error: 'Counter service unavailable' });
  });

  test('resolves pathParameters.proxy like the rawPath form', async () => {
    const send = mockSend(async () => ({ Attributes: { value: 3 } }));
    const response = await handler({
      pathParameters: { proxy: 'v1/cadendengel-portfolio/website-page-loads/up' },
      requestContext: { http: { method: 'GET' } },
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { value: 3 });
    const command = send.mock.calls[0].arguments[0];
    assert.ok(command instanceof UpdateCommand);
    assert.deepEqual(command.input.Key, { counterId: 'cadendengel-portfolio#website-page-loads' });
  });

  test('uses ALLOWED_ORIGIN for the CORS header when set', async () => {
    process.env.ALLOWED_ORIGIN = 'http://localhost:5173';
    try {
      const response = await handler(methodEvent('OPTIONS'));
      assert.equal(response.headers['Access-Control-Allow-Origin'], 'http://localhost:5173');
    } finally {
      delete process.env.ALLOWED_ORIGIN;
    }
  });
});
