/**
 * Конфигурация приложения.
 *
 * Значения читаются из переменных окружения. Дефолты — тестовые плейсхолдеры
 * для локальной разработки; в production задайте реальные значения через env.
 */
export const config = {
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'postgres',
    name: process.env.DB_NAME ?? 'sms-service',
  },
  redis: {
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
  },
  port: Number(process.env.PORT ?? 1344),
  login: process.env.SMPP_LOGIN ?? 'test_login',
  password: process.env.SMPP_PASSWORD ?? 'test_password',
  alphaname: process.env.SMPP_ALPHA ?? 'TEST',
  smppHost: process.env.SMPP_HOST ?? 'localhost',
  smppPort: Number(process.env.SMPP_PORT ?? 2775),
  // Ограничение периода отправки (часы, 0–23). undefined — без ограничений.
  sendWindowStart: process.env.SEND_WINDOW_START
    ? Number(process.env.SEND_WINDOW_START)
    : undefined,
  sendWindowEnd: process.env.SEND_WINDOW_END ? Number(process.env.SEND_WINDOW_END) : undefined,
};
