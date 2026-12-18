import Redis, { Redis as IRedis } from 'ioredis';
import { QueueMessage, QueueStats } from '../types';
import { config } from '../config';
import { logger } from './logger';

/**
 * Сервис очереди на базе ioredis.
 * Использует Redis List для FIFO очереди и отдельный ключ для DLQ.
 * LPUSH + BRPOP дают порядок FIFO (первым добавлен — первым обработан).
 */
class QueueService {
  private redis: IRedis;
  private readonly queueKey = 'sms:queue';
  private readonly deadKey = 'sms:dead';
  private readonly maxRetries = 3;

  constructor(redisUrl?: string) {
    this.redis = new Redis(redisUrl || config.redis.url, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        if (times > 5) {
          return null; // не повторять после 5 попыток
        }
        return Math.min(times * 200, 2000);
      },
    });
    this.redis.on('error', (err) => {
      logger.error('Redis error', { error: err.message });
    });
    this.redis.on('connect', () => {
      logger.info('Подключено к Redis');
    });
  }

  /** Добавить сообщение в очередь. */
  async enqueue(message: QueueMessage): Promise<void> {
    const serialized = JSON.stringify(message);
    await this.redis.lpush(this.queueKey, serialized);
  }

  /**
   * Получить следующее сообщение из очереди (блокирующее, с таймаутом).
   * Возвращает null если очередь пуста.
   */
  async dequeue(timeout = 5): Promise<QueueMessage | null> {
    const result = await this.redis.brpop(this.queueKey, timeout);
    if (!result) return null; // [key, message]
    return JSON.parse(result[1]) as QueueMessage;
  }

  /** Отправить сообщение в DLQ (мертвая очередь). */
  async moveToDead(message: QueueMessage, reason: string): Promise<void> {
    const deadMessage = { ...message, deadReason: reason };
    await this.redis.lpush(this.deadKey, JSON.stringify(deadMessage));
  }

  /** Повторная попытка: увеличить retryCount и положить обратно в очередь. */
  async retry(message: QueueMessage): Promise<QueueMessage> {
    const updated = { ...message, retryCount: message.retryCount + 1 };
    await this.enqueue(updated);
    return updated;
  }

  /** Получить статистику очереди. */
  async getStats(): Promise<QueueStats> {
    const [pending, dead] = await Promise.all([
      this.redis.llen(this.queueKey),
      this.redis.llen(this.deadKey),
    ]);
    return { pending, dead };
  }

  /** Очистить очередь (для тестов). */
  async clear(): Promise<void> {
    await this.redis.del(this.queueKey, this.deadKey);
  }

  /** Закрыть соединение. */
  async close(): Promise<void> {
    await this.redis.quit();
  }

  get maxRetriesCount(): number {
    return this.maxRetries;
  }
}

let sharedQueue: QueueService | null = null;

/** Общий экземпляр очереди на процесс (единое Redis-соединение). */
export function getQueueService(): QueueService {
  if (!sharedQueue) {
    sharedQueue = new QueueService();
  }
  return sharedQueue;
}

export default QueueService;
