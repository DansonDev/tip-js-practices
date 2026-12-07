import { once } from 'node:events';
import { createApp } from './app.js';
import { readConfig } from './config.js';
import { createPool } from './db.js';
import { createShutdown } from './lifecycle.js';
import { createLogger } from './logger.js';
import { createPostgresStore } from './store.js';

let pool;
let logger = createLogger();

try {
  const config = readConfig();
  logger = createLogger({ level: config.logLevel });
  pool = createPool(config.connectionString, () => logger.log('warn', 'database_connection_error'));
  const store = createPostgresStore(pool);
  const app = createApp({ ...config, store, logger });
  const server = app.listen(config.port, config.host);
  await once(server, 'listening');
  logger.log('info', 'server_listening', {
    host: config.host,
    port: config.port,
    version: config.releaseVersion,
  });

  const shutdown = createShutdown({ server, pool, logger });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      shutdown(signal).then(
        () => {
          process.exitCode = 0;
        },
        () => {
          process.exitCode = 1;
          server.closeAllConnections();
          process.exit();
        },
      );
    });
  }
} catch (error) {
  logger.log('error', 'startup_failed', {
    reason: pool ? (error.code === 'EADDRINUSE' ? 'port_in_use' : 'listen_failed') : error.message,
  });
  if (pool) {
    await pool.end().catch(() => {});
  }
  process.exitCode = 1;
}
