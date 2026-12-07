export function createShutdown({ server, pool, logger, timeoutMs = 10_000 }) {
  let pending;

  return function shutdown(signal) {
    if (!pending) {
      pending = Promise.resolve().then(async () => {
        let timer;
        try {
          const deadline = new Promise((_resolve, reject) => {
            timer = setTimeout(() => reject(new Error('Shutdown timed out')), timeoutMs);
          });
          const close = async () => {
            try {
              await new Promise((resolve, reject) => {
                server.close((error) => {
                  if (error) {
                    reject(error);
                  } else {
                    resolve();
                  }
                });
              });
            } finally {
              await pool.end();
            }
          };
          await Promise.race([close(), deadline]);
          logger.log('info', 'shutdown_complete', { signal });
        } catch (error) {
          logger.log('error', 'shutdown_failed', { signal });
          throw error;
        } finally {
          clearTimeout(timer);
        }
      });
    }
    return pending;
  };
}
