import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import routes from './routes';
import { logger } from './shared/logger';
import { AppError } from './shared/errors';
import { openApiSpec } from './shared/swagger';

/** Настройки CORS на основе ALLOWED_ORIGINS. */
function buildCorsOptions(): cors.CorsOptions {
  const allowed = process.env.ALLOWED_ORIGINS;
  if (allowed) {
    return {
      origin: allowed
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    };
  }
  if (process.env.NODE_ENV === 'production') {
    // В production без явного списка — CORS выключен.
    return { origin: false };
  }
  // В dev/test — разрешаем все origin.
  return { origin: true };
}

export function createApp(): express.Application {
  const app = express();

  // Доверяем первому прокси, чтобы req.ip был корректным за reverse-proxy.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors(buildCorsOptions()));

  // Логирование запросов
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info('HTTP', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  // Парсинг тела запроса (SMS-сообщения небольшие — лимит 100kb)
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  // Документация API
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Маршруты
  app.use('/api', routes);

  // Проверка здоровья
  app.get('/health', (_req: express.Request, res: express.Response) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  });

  // 404
  app.use((_req: express.Request, res: express.Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Обработчик ошибок
  app.use(
    (err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      if (err instanceof AppError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      logger.error('Unhandled error', { message: err.message, stack: err.stack });
      res.status(500).json({ error: 'Internal server error' });
    }
  );

  return app;
}

export { logger };
