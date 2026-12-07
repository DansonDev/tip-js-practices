import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const levels = { debug: 0, info: 1, warn: 2, error: 3 };
const sensitive = new Set(['password', 'authorization', 'cookie', 'connectionstring']);
const redact = (key, value) => (sensitive.has(key.toLowerCase()) ? '[REDACTED]' : value);

export function createLogger({
  level = 'info',
  output = process.stdout,
  clock = () => new Date(),
} = {}) {
  return {
    log(eventLevel, event, fields = {}) {
      if (levels[eventLevel] < levels[level]) {
        return;
      }
      const entry = { ...fields, timestamp: clock().toISOString(), level: eventLevel, event };
      output.write(`${JSON.stringify(entry, redact)}\n`);
    },
  };
}

export function requestLogger({
  logger,
  createRequestId = randomUUID,
  clock = () => performance.now(),
  slowRequestMs = 500,
}) {
  return (req, res, next) => {
    const requestId = createRequestId();
    const started = clock();
    const { method, path } = req;
    res.setHeader('X-Request-Id', requestId);
    res.once('finish', () => {
      const durationMs = clock() - started;
      const fields = { requestId, method, path, status: res.statusCode, durationMs };
      logger.log('info', 'http_request', fields);
      if (durationMs >= slowRequestMs) {
        logger.log('warn', 'slow_request', { ...fields, thresholdMs: slowRequestMs });
      }
    });
    next();
  };
}
