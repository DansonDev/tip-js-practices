import assert from 'node:assert/strict';
import test from 'node:test';
import { createShutdown } from '../../src/lifecycle.js';

function fixture(timeoutMs, { serverStalls = false, poolStalls = false } = {}) {
  const calls = [];
  let closeCallback;
  const shutdown = createShutdown({
    server: {
      close(callback) {
        calls.push('close');
        if (!serverStalls) {
          closeCallback = callback;
        }
      },
    },
    pool: {
      async end() {
        calls.push('end');
        if (poolStalls) {
          await new Promise(() => {});
        }
      },
    },
    logger: { log: (level, event, fields) => calls.push({ level, event, fields }) },
    timeoutMs,
  });
  return { shutdown, calls, drained: () => closeCallback() };
}

test('shutdown прекращает приём запросов, закрывает pool и пишет итоговый лог', async () => {
  const { shutdown, calls, drained } = fixture(500);
  const stopping = shutdown('SIGTERM');
  await Promise.resolve();
  assert.deepEqual(calls, ['close']);
  drained();
  await stopping;
  assert.deepEqual(calls, [
    'close',
    'end',
    { level: 'info', event: 'shutdown_complete', fields: { signal: 'SIGTERM' } },
  ]);
});

test('повторный shutdown возвращает тот же promise и не закрывает ресурсы дважды', async () => {
  const { shutdown, calls, drained } = fixture(500);
  const first = shutdown('SIGINT');
  assert.equal(shutdown('SIGTERM'), first);
  await Promise.resolve();
  drained();
  await first;
  assert.equal(shutdown('SIGTERM'), first);
  assert.deepEqual(calls.slice(0, 2), ['close', 'end']);
  assert.equal(calls.length, 3);
});

test('shutdown завершается ошибкой после ограниченного таймаута', async () => {
  const errorEvent = { level: 'error', event: 'shutdown_failed', fields: { signal: 'SIGTERM' } };
  const serverStalled = fixture(15, { serverStalls: true });
  await assert.rejects(serverStalled.shutdown('SIGTERM'), /Shutdown timed out/);
  assert.deepEqual(serverStalled.calls, ['close', errorEvent]);

  const poolStalled = fixture(15, { poolStalls: true });
  const stopping = poolStalled.shutdown('SIGTERM');
  await Promise.resolve();
  poolStalled.drained();
  await assert.rejects(stopping, /Shutdown timed out/);
  assert.deepEqual(poolStalled.calls, ['close', 'end', errorEvent]);
});
