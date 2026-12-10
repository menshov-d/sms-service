import QueueService from '../shared/queue-service';
import { sendSms } from './sms-service';
import { getDb } from '../shared/db';
import { Sms } from '../entities/Sms';
import { QueueMessage, SmsResult, SmsStatus } from '../types';
import { isInSendWindow, getTimeUntilWindow } from '../shared/send-window';
import { sleep } from '../shared/retry-policy';
import { logger } from '../shared/logger';

const DEQUEUE_TIMEOUT_SEC = 2;
const MAX_OFF_WINDOW_WAIT_MS = 30_000;
const SLEEP_CHUNK_MS = 500;
const ERROR_BACKOFF_MS = 1000;

/**
 * Воркер обработки очереди SMS.
 * Единый последовательный цикл: BRPOP -> проверка окна -> отправка -> сохранение.
 * При ошибке отправки — повторная попытка (retryCount++), при исчерпании — DLQ.
 */
export class QueueProcessor {
  private stopped = false;
  private loopPromise: Promise<void> | null = null;

  constructor(private readonly queue: QueueService) {}

  /** Запустить цикл обработки (идемпотентно). */
  start(): void {
    if (this.loopPromise) return;
    this.stopped = false;
    this.loopPromise = this.loop().catch((err) => {
      logger.error('Queue processor остановился из-за ошибки', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
    logger.info('Queue processor запущен');
  }

  private async loop(): Promise<void> {
    while (!this.stopped) {
      try {
        // Вне окна отправки — ждём, не забирая сообщения из очереди
        // (иначе сообщение будет перекладываться обратно в бесконечном цикле).
        if (!isInSendWindow()) {
          const waitMs = Math.min(getTimeUntilWindow(), MAX_OFF_WINDOW_WAIT_MS);
          logger.info('Вне окна отправки, ожидание', { waitMs });
          await this.interruptibleSleep(waitMs);
          continue;
        }

        const message = await this.queue.dequeue(DEQUEUE_TIMEOUT_SEC);
        if (!message) continue;

        if (this.stopped) {
          // Возвращаем сообщение в очередь, чтобы не потерять при остановке.
          await this.queue.enqueue(message);
          break;
        }

        await this.handleMessage(message);
      } catch (err) {
        logger.error('Ошибка обработки очереди', {
          error: err instanceof Error ? err.message : String(err),
        });
        await this.interruptibleSleep(ERROR_BACKOFF_MS);
      }
    }
    logger.info('Queue processor остановлен');
  }

  async handleMessage(message: QueueMessage): Promise<void> {
    const result = await sendSms(message.phone, message.content);

    if (result.success) {
      await this.persist(message, SmsStatus.SENT, result);
      logger.info('SMS отправлено', {
        phone: message.phone,
        messageId: result.messageId,
      });
      return;
    }

    const attempts = message.retryCount + 1;
    if (attempts <= this.queue.maxRetriesCount) {
      const updated = await this.queue.retry(message);
      logger.warn('Повторная попытка отправки SMS', {
        phone: message.phone,
        attempt: updated.retryCount,
        max: this.queue.maxRetriesCount,
        error: result.error,
      });
      return;
    }

    await this.queue.moveToDead(message, result.error ?? 'Неизвестная ошибка');
    await this.persist(message, SmsStatus.FAILED, result);
    logger.error('SMS перемещено в DLQ', {
      phone: message.phone,
      error: result.error,
    });
  }

  /** Сохранить результат отправки в БД. */
  private async persist(
    message: QueueMessage,
    status: SmsStatus,
    result: SmsResult
  ): Promise<void> {
    const em = getDb();
    const sms = new Sms({
      phone: message.phone,
      content: message.content,
      status,
      smscount: result.smscount,
      messageId: result.messageId,
      error: result.success ? undefined : result.error,
      dateSend: result.success ? new Date() : undefined,
    });
    em.persist(sms);
    await em.flush();
  }

  /** Прерываемый сон: реагирует на stop(). */
  private async interruptibleSleep(ms: number): Promise<void> {
    let elapsed = 0;
    while (elapsed < ms && !this.stopped) {
      const chunk = Math.min(SLEEP_CHUNK_MS, ms - elapsed);
      await sleep(chunk);
      elapsed += chunk;
    }
  }

  /** Остановить воркер и дождаться завершения текущей итерации. */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.loopPromise) {
      await this.loopPromise;
      this.loopPromise = null;
    }
  }
}

/** Создать и запустить обработчик очереди. */
export function startQueueProcessor(queue: QueueService): QueueProcessor {
  const processor = new QueueProcessor(queue);
  processor.start();
  return processor;
}
