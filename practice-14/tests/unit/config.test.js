import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';

test('readConfig читает полную корректную конфигурацию', () => {
  const config = readConfig({
    API_PORT: '5513',
    DATABASE_URL: 'postgresql://user:password@127.0.0.1:5432/test',
    ENABLE_DEBUG_RESET: 'true',
  });
  assert.deepEqual(config, {
    host: '127.0.0.1',
    port: 5513,
    environment: 'development',
    logLevel: 'info',
    releaseVersion: '0.0.0-local',
    slowRequestMs: 500,
    connectionString: 'postgresql://user:password@127.0.0.1:5432/test',
    enableDebugReset: true,
  });
});

test('readConfig использует безопасные значения по умолчанию', () => {
  const config = readConfig({ DATABASE_URL: 'postgresql://example' });
  assert.equal(config.port, 5505);
  assert.equal(config.enableDebugReset, false);
});

test('readConfig отклоняет отсутствие DATABASE_URL и строку из пробелов', () => {
  for (const env of [{}, { DATABASE_URL: ' \t ' }]) {
    assert.throws(() => readConfig(env), /DATABASE_URL/);
  }
});
test('readConfig отклоняет порт вне диапазона и нечисловой порт', () => {
  const DATABASE_URL = 'postgresql://fixture:sample@localhost/test';
  for (const API_PORT of ['abc', '1023', '65536', '5505.5']) {
    assert.throws(
      () => readConfig({ DATABASE_URL, API_PORT }),
      (error) => {
        assert.match(error.message, /API_PORT/);
        assert.doesNotMatch(error.message, /sample/);
        return true;
      },
      API_PORT,
    );
  }
  for (const API_PORT of ['1024', '65535']) {
    assert.equal(readConfig({ DATABASE_URL, API_PORT }).port, Number(API_PORT));
  }
});
test('readConfig принимает только true или false для ENABLE_DEBUG_RESET', () => {
  const DATABASE_URL = 'postgresql://example';
  assert.equal(readConfig({ DATABASE_URL, ENABLE_DEBUG_RESET: 'false' }).enableDebugReset, false);
  assert.equal(readConfig({ DATABASE_URL, ENABLE_DEBUG_RESET: 'true' }).enableDebugReset, true);
  for (const value of ['TRUE', ' true ', '', '1', true]) {
    assert.throws(
      () => readConfig({ DATABASE_URL, ENABLE_DEBUG_RESET: value }),
      /ENABLE_DEBUG_RESET/,
    );
  }
});
