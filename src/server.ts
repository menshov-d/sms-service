import { connectToDb, closeDb } from './shared/db';
import { createApp } from './app';
import { startQueueProcessor } from './services/queue-processor';
import { getQueueService } from './shared/queue-service';
import { closeSmppClient } from './services/sms-service';
import { config } from './config';
import { logger } from './shared/logger';

const SHUTDOWN_TIMEOUT_MS = 10000;

async function start(): Promise<void> {
  // 1. Подключение к PostgreSQL
  await connectToDb();

  // 2. Общий Redis-клиент и запуск обработчика очереди
  const queue = getQueueService();
  const processor = startQueueProcessor(queue);

  // 3. HTTP-сервер
  const app = createApp();
  const server = app.listen(config.port, () => {
    logger.info(`Сервер запущен на порту ${config.port}`);
  });

  // 4. Graceful shutdown
  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} получен. Остановка...`);

    const forceExit = setTimeout(() => {
      logger.error('Принудительное завершение: превышено время остановки');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);

    try {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await processor.stop();
      await closeSmppClient();
      await queue.close();
      await closeDb();
      clearTimeout(forceExit);
      logger.info('Сервер остановлен');
      process.exit(0);
    } catch (err) {
      logger.error('Ошибка при остановке', {
        error: err instanceof Error ? err.message : String(err),
      });
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.error('unhandledRejection', { reason: String(reason) });
  });
  process.on('uncaughtException', (err) => {
    logger.error('uncaughtException', { error: err.message, stack: err.stack });
    void shutdown('uncaughtException');
  });
}

start().catch((err) => {
  logger.error('Ошибка запуска', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
