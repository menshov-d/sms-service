import fs from 'fs';
import winston from 'winston';

const logDir = process.env.LOG_DIR || 'logs';

// Гарантируем наличие каталога для файловых транспортов.
try {
  fs.mkdirSync(logDir, { recursive: true });
} catch {
  // Если каталог создать не удалось — продолжаем с консольным транспортом.
}

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'sms-service' },
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: `${logDir}/error.log`, level: 'error' }),
    new winston.transports.File({ filename: `${logDir}/combined.log` }),
  ],
});
