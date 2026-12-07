function parsePort(raw) {
  if (!/^\d+$/.test(raw)) {
    throw new Error('API_PORT должен быть целым числом от 1024 до 65535.');
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('API_PORT должен быть целым числом от 1024 до 65535.');
  }
  return port;
}

function parseBoolean(raw, name) {
  if (raw === undefined) {
    return false;
  }
  if (raw === 'true') {
    return true;
  }
  if (raw === 'false') {
    return false;
  }
  throw new Error(`${name} должен быть true или false.`);
}

function readChoice(raw, fallback, allowed, name) {
  const value = raw ?? fallback;
  if (!allowed.includes(value)) {
    throw new Error(`${name} допускает ${allowed.join(', ')}.`);
  }
  return value;
}

export function readConfig(env = process.env) {
  const connectionString = env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('Не задан DATABASE_URL. Создайте .env по образцу .env.example.');
  }
  const host = env.API_HOST ?? '127.0.0.1';
  if (typeof host !== 'string' || !/^\S{1,255}$/.test(host)) {
    throw new Error('API_HOST должен содержать от 1 до 255 символов без пробелов.');
  }
  const environment = readChoice(
    env.NODE_ENV,
    'development',
    ['development', 'test', 'production'],
    'NODE_ENV',
  );
  const logLevel = readChoice(
    env.LOG_LEVEL,
    'info',
    ['debug', 'info', 'warn', 'error'],
    'LOG_LEVEL',
  );
  const releaseVersion = env.RELEASE_VERSION ?? '0.0.0-local';
  if (typeof releaseVersion !== 'string' || !/^[a-zA-Z0-9._-]{1,64}$/.test(releaseVersion)) {
    throw new Error('Некорректный RELEASE_VERSION.');
  }
  const enableDebugReset = parseBoolean(env.ENABLE_DEBUG_RESET, 'ENABLE_DEBUG_RESET');
  if (environment === 'production' && enableDebugReset) {
    throw new Error('ENABLE_DEBUG_RESET=true запрещён в production.');
  }
  const slowRequest = env.SLOW_REQUEST_MS ?? '500';
  const slowRequestMs = Number(slowRequest);
  if (typeof slowRequest !== 'string' || !/^[1-9]\d*$/.test(slowRequest) || slowRequestMs > 60000) {
    throw new Error('SLOW_REQUEST_MS должен быть целым числом от 1 до 60000.');
  }
  return {
    host,
    port: parsePort(env.API_PORT ?? '5505'),
    connectionString,
    enableDebugReset,
    environment,
    logLevel,
    releaseVersion,
    slowRequestMs,
  };
}
