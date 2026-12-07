import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';

const env = { DATABASE_URL: 'postgresql://example' };

test('readConfig читает API_HOST и отклоняет пробельное значение', () => {
  assert.equal(readConfig({ ...env, API_HOST: '0.0.0.0' }).host, '0.0.0.0');
  for (const host of ['', ' ', 'local host', 'a'.repeat(256)]) {
    assert.throws(() => readConfig({ ...env, API_HOST: host }), /API_HOST/);
  }
});

test('readConfig применяет безопасные значения NODE_ENV, LOG_LEVEL и RELEASE_VERSION', () => {
  const { host, environment, logLevel, releaseVersion } = readConfig(env);
  assert.deepEqual(
    { host, environment, logLevel, releaseVersion },
    {
      host: '127.0.0.1',
      environment: 'development',
      logLevel: 'info',
      releaseVersion: '0.0.0-local',
    },
  );
  const explicit = readConfig({
    ...env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'warn',
    RELEASE_VERSION: '1.0.0_rc-1',
  });
  assert.equal(explicit.environment, 'test');
  assert.equal(explicit.logLevel, 'warn');
  assert.equal(explicit.releaseVersion, '1.0.0_rc-1');
});

test('readConfig отклоняет неизвестные environment, log level и release version', () => {
  for (const [name, values] of Object.entries({
    NODE_ENV: ['qa', 'Production'],
    LOG_LEVEL: ['', 'verbose'],
    RELEASE_VERSION: ['', '1.0 RC', 'a'.repeat(65)],
  })) {
    for (const value of values) {
      assert.throws(() => readConfig({ ...env, [name]: value }), new RegExp(name));
    }
  }
});

test('readConfig запрещает ENABLE_DEBUG_RESET=true в production', () => {
  assert.throws(
    () => readConfig({ ...env, NODE_ENV: 'production', ENABLE_DEBUG_RESET: 'true' }),
    /ENABLE_DEBUG_RESET/,
  );
  assert.equal(
    readConfig({ ...env, NODE_ENV: 'production', ENABLE_DEBUG_RESET: 'false' }).enableDebugReset,
    false,
  );
  assert.equal(
    readConfig({ ...env, NODE_ENV: 'test', ENABLE_DEBUG_RESET: 'true' }).enableDebugReset,
    true,
  );
});
