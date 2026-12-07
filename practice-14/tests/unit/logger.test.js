import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { readConfig } from '../../src/config.js';
import { createLogger, requestLogger } from '../../src/logger.js';

const time = '2026-12-07T12:00:00.000Z';

function capture(level) {
  const lines = [];
  const logger = createLogger({
    level,
    output: { write: (line) => lines.push(line) },
    clock: () => new Date(time),
  });
  return { logger, lines };
}

function observeRequest(logger, duration, slowRequestMs) {
  const ticks = [20, 20 + duration];
  const response = new EventEmitter();
  response.setHeader = (name, value) => {
    assert.equal(name, 'X-Request-Id');
    response.requestId = value;
  };
  const request = { method: 'GET', path: '/api/tasks', originalUrl: '/api/tasks?q=PRIVATE' };
  let advanced = false;
  requestLogger({
    logger,
    createRequestId: () => 'test-request-id',
    clock: () => ticks.shift(),
    slowRequestMs,
  })(request, response, () => {
    advanced = true;
  });
  assert.equal(advanced, true);
  response.statusCode = 201;
  return response;
}

test('logger пишет одну JSON-запись с обязательными полями', () => {
  const { logger, lines } = capture('info');
  logger.log('info', 'server_listening', { port: 5505 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].split('\n').length, 2);
  assert.equal(lines[0].endsWith('\n'), true);
  assert.deepEqual(JSON.parse(lines[0]), {
    timestamp: time,
    level: 'info',
    event: 'server_listening',
    port: 5505,
  });
});

test('logger отбрасывает события ниже настроенного уровня', () => {
  const { logger, lines } = capture('warn');
  for (const level of ['debug', 'info', 'warn', 'error']) {
    logger.log(level, 'test');
  }
  assert.deepEqual(
    lines.map((line) => JSON.parse(line).level),
    ['warn', 'error'],
  );
});

test('logger скрывает password, authorization, cookie и connectionString', () => {
  const { logger, lines } = capture('info');
  logger.log('info', 'test', {
    Password: 'DEMO-PASSWORD',
    session: [
      {
        Cookie: 'DEMO-COOKIE',
        nested: { AuthoriZation: 'DEMO-TOKEN', connectionSTRING: 'DEMO-URL', safe: true },
      },
    ],
  });
  assert.doesNotMatch(lines[0], /DEMO-/);
  const { Password, session } = JSON.parse(lines[0]);
  assert.equal(Password, '[REDACTED]');
  assert.deepEqual(session, [
    {
      Cookie: '[REDACTED]',
      nested: { AuthoriZation: '[REDACTED]', connectionSTRING: '[REDACTED]', safe: true },
    },
  ]);
});

test('requestLogger возвращает X-Request-Id и фиксирует метод, путь, статус и durationMs', () => {
  const { logger, lines } = capture('info');
  const response = observeRequest(logger, 4.25);
  assert.equal(lines.length, 0);
  response.emit('finish');
  response.emit('finish');
  assert.equal(lines.length, 1);
  assert.doesNotMatch(lines[0], /PRIVATE/);
  assert.deepEqual(JSON.parse(lines[0]), {
    timestamp: time,
    level: 'info',
    event: 'http_request',
    requestId: response.requestId,
    method: 'GET',
    path: '/api/tasks',
    status: 201,
    durationMs: 4.25,
  });
});

test('Вариант 5: медленный запрос создаёт отдельное warn при достижении порога', () => {
  const env = { DATABASE_URL: 'postgresql://example' };
  const { slowRequestMs } = readConfig({ ...env, SLOW_REQUEST_MS: '25' });
  assert.equal(slowRequestMs, 25);
  assert.equal(readConfig({ ...env, SLOW_REQUEST_MS: '60000' }).slowRequestMs, 60000);
  for (const value of ['0', '25.5', ' 25 ', '60001']) {
    assert.throws(() => readConfig({ ...env, SLOW_REQUEST_MS: value }), /SLOW_REQUEST_MS/);
  }
  const { logger, lines } = capture('info');
  observeRequest(logger, 24.5, slowRequestMs).emit('finish');
  const slow = observeRequest(logger, 25, slowRequestMs);
  slow.emit('finish');
  const records = lines.map((line) => JSON.parse(line));
  assert.deepEqual(
    records.map(({ event, level }) => [event, level]),
    [
      ['http_request', 'info'],
      ['http_request', 'info'],
      ['slow_request', 'warn'],
    ],
  );
  assert.deepEqual(records[2], {
    ...records[1],
    level: 'warn',
    event: 'slow_request',
    thresholdMs: 25,
    requestId: slow.requestId,
    durationMs: 25,
  });
});
