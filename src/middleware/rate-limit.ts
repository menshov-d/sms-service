import { rateLimit } from 'express-rate-limit';

// Глобальный лимитер — 100 запросов за 15 минут на IP.
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

// Лимитер для SMS — 10 запросов в минуту на IP.
// Защита от спама SMS / злоупотреблений.
// Ключ по умолчанию учитывает IPv6 (ipKeyGenerator) и req.ip с учётом trust proxy.
export const smsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Превышен лимит SMS. Попробуйте через 1 минуту.' },
});
