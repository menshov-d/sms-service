import request from 'supertest';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

// Минимальное Express-приложение, имитирующее createApp() без зависимостей от БД/Redis
function createTestApp(): express.Application {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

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
    res.status(404).json({ error: 'Не найдено' });
  });

  // Обработчик ошибок
  app.use(
    (err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
  );

  return app;
}

const app = createTestApp();

describe('HTTP (изолированно)', () => {
  describe('GET /health', () => {
    it('должен возвращать 200 со статусом ok', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body).toHaveProperty('timestamp');
      expect(res.body).toHaveProperty('uptime');
    });
  });

  describe('Обработчик 404', () => {
    it('должен возвращать 404 для неизвестных маршрутов', async () => {
      const res = await request(app).get('/unknown');
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Не найдено');
    });
  });

  describe('CORS заголовки', () => {
    it('должен включать заголовок Access-Control-Allow-Origin', async () => {
      const res = await request(app).get('/health').set('Origin', 'http://localhost:3000');
      expect(res.headers['access-control-allow-origin']).toBeDefined();
    });
  });

  describe('Заголовки Helmet', () => {
    it('должен включать X-Content-Type-Options: nosniff', async () => {
      const res = await request(app).get('/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it('должен включать заголовок X-Frame-Options', async () => {
      const res = await request(app).get('/health');
      expect(res.headers['x-frame-options']).toBeDefined();
    });
  });
});
