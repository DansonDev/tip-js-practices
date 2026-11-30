import { once } from 'node:events';
import { createApp } from './app.js';
import { readConfig } from './config.js';
import { createPool } from './db.js';
import { createPostgresStore } from './store.js';

let pool;
let databaseConnected = false;

try {
  const config = readConfig();
  pool = createPool(config.connectionString);
  const store = createPostgresStore(pool);
  if (!(await store.ping())) throw new Error('Проверка соединения не прошла.');
  databaseConnected = true;
  const app = createApp({ store, enableDebugReset: config.enableDebugReset });
  const server = app.listen(config.port, '127.0.0.1');
  await once(server, 'listening');
  console.log(`API ПР12: http://127.0.0.1:${config.port}/api`);
  console.log('Хранилище: PostgreSQL. Остановка: Ctrl+C.');

  let stopping = false;
  async function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    console.log(`\nПолучен ${signal}. Завершение работы...`);
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      shutdown(signal).catch(() => {
        console.error('Не удалось завершить работу API.');
        process.exitCode = 1;
      });
    });
  }
} catch (error) {
  let message = error.message;
  if (pool && !databaseConnected) message = 'Не удалось подключиться к PostgreSQL. Проверьте DATABASE_URL и доступность базы.';
  if (error.code === 'EADDRINUSE') message = 'Порт API занят.';
  console.error(`API не запущен: ${message}`);
  if (pool) await pool.end().catch(() => {});
  process.exitCode = 1;
}
