import request from 'supertest';
import express from 'express';
import { globalLimiter, smsLimiter } from '../../src/middleware/rate-limit';

describe('Rate Limiting', () => {
  describe('globalLimiter', () => {
    let app: express.Application;

    beforeEach(() => {
      app = express();
      app.use(globalLimiter);
      app.get('/test', (_req, res) => res.send('ok'));
    });

    it('должен разрешать запросы в пределах лимита', async () => {
      const res = await request(app).get('/test');
      expect(res.status).toBe(200);
      expect(res.headers['ratelimit-limit']).toBeDefined();
      expect(res.headers['ratelimit-remaining']).toBeDefined();
    });

    it('должен возвращать 429 при превышении лимита', async () => {
      // Отправляем много запросов быстро
      const promises = Array.from({ length: 150 }, () => request(app).get('/test'));
      const results = await Promise.all(promises);

      const successCount = results.filter((r) => r.status === 200).length;
      const throttledCount = results.filter((r) => r.status === 429).length;

      expect(successCount).toBeLessThanOrEqual(100); // максимум 100
      expect(throttledCount).toBeGreaterThan(0);
    });
  });

  describe('smsLimiter', () => {
    let app: express.Application;

    beforeEach(() => {
      app = express();
      app.use(smsLimiter);
      app.post('/sms', (_req, res) => res.send('sent'));
    });

    it('должен разрешать до 10 SMS-запросов в минуту', async () => {
      const results = await Promise.all(
        Array.from({ length: 10 }, () => request(app).post('/sms'))
      );

      const successCount = results.filter((r) => r.status === 200).length;
      expect(successCount).toBe(10);
    });

    it('должен блокировать 11-й запрос в ту же минуту', async () => {
      // Отправляем 10 успешных запросов
      await Promise.all(Array.from({ length: 10 }, () => request(app).post('/sms')));

      // 11-й должен быть заблокирован
      const res = await request(app).post('/sms');
      expect(res.status).toBe(429);
      expect(res.body.error).toBe('Превышен лимит SMS. Попробуйте через 1 минуту.');
    });
  });
});
