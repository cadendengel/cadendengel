import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

// TABLE_NAME is read when index.mjs loads, so this file imports it with no table name set
delete process.env.COUNTER_TABLE_NAME;
const { handler } = await import('./index.mjs');

afterEach(() => mock.restoreAll());

test('returns 500 when the counter table is not configured', async () => {
  const send = mock.method(DynamoDBDocumentClient.prototype, 'send', async () => ({}));
  const response = await handler({
    rawPath: '/api/counter/v1/cadendengel-portfolio/website-page-loads/',
    requestContext: { http: { method: 'GET' } },
  });

  assert.equal(response.statusCode, 500);
  assert.deepEqual(JSON.parse(response.body), { error: 'Counter table is not configured' });
  assert.equal(send.mock.callCount(), 0);
});
