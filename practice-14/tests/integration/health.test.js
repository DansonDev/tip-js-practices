import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { request, startServer } from '../support/http.js';

async function checkHealth(store, path, check) {
  const server = await startServer(createApp({ store, releaseVersion: '1.0.0' }));
  try {
    const { response, body } = await request(server.origin, path);
    check(response, body);
  } finally {
    await server.close();
  }
}

test('GET /health/live отвечает 200 без обращения к PostgreSQL', async () => {
  let accesses = 0;
  const store = new Proxy(
    {},
    {
      get() {
        accesses += 1;
        throw new Error('store touched');
      },
    },
  );
  await checkHealth(store, '/health/live', (response, body) => {
    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: 'ok' });
  });
  assert.equal(accesses, 0);
});

test('GET /health/ready отвечает 200 и сообщает версию при доступной базе', async () => {
  let pings = 0;
  const store = {
    async ping() {
      pings += 1;
      return true;
    },
  };
  await checkHealth(store, '/health/ready', (response, body) => {
    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: 'ready', version: '1.0.0' });
  });
  assert.equal(pings, 1);
});

test('GET /health/ready отвечает 503 без внутренних деталей при отказе базы', async () => {
  const throwConnectionError = async () => {
    throw Object.assign(new Error('private database details'), { code: '08006' });
  };
  for (const ping of [throwConnectionError, async () => false]) {
    await checkHealth({ ping }, '/health/ready', (response, body) => {
      assert.equal(response.status, 503);
      assert.deepEqual(body, { status: 'not_ready', version: '1.0.0' });
    });
  }
});
