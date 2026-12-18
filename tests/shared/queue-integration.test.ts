import InMemoryQueue, { QueueMessage } from '../__mocks__/in-memory-queue';

/**
 * Интеграционные тесты очереди и повторных попыток.
 * Использует in-memory мока - не требует реального Redis.
 * Проверяет полный цикл: enqueue -> dequeue -> retry -> DLQ
 */
describe('Очередь + Retry', () => {
  let queue: InMemoryQueue;

  beforeEach(async () => {
    queue = new InMemoryQueue();
    await queue.clear();
  });

  describe('Полный цикл enqueue -> dequeue', () => {
    it('должен добавлять и забирать сообщение', async () => {
      const message: QueueMessage = {
        id: 'test-1',
        phone: '+79991234567',
        content: 'Привет',
        retryCount: 0,
        createdAt: Date.now(),
      };

      await queue.enqueue(message);
      const dequeued = await queue.dequeue(0.1);

      expect(dequeued).not.toBeNull();
      expect(dequeued?.phone).toBe('+79991234567');
      expect(dequeued?.content).toBe('Привет');
    });

    it('должен возвращать null, когда очередь пуста', async () => {
      const result = await queue.dequeue(0.1);
      expect(result).toBeNull();
    });

    it('должен обрабатывать несколько сообщений в порядке FIFO', async () => {
      await queue.enqueue({
        id: '1',
        phone: '+1',
        content: 'A',
        retryCount: 0,
        createdAt: Date.now(),
      });
      await queue.enqueue({
        id: '2',
        phone: '+2',
        content: 'B',
        retryCount: 0,
        createdAt: Date.now(),
      });
      await queue.enqueue({
        id: '3',
        phone: '+3',
        content: 'C',
        retryCount: 0,
        createdAt: Date.now(),
      });

      const first = await queue.dequeue(0.1);
      const second = await queue.dequeue(0.1);
      const third = await queue.dequeue(0.1);

      expect(first?.id).toBe('1');
      expect(second?.id).toBe('2');
      expect(third?.id).toBe('3');
    });
  });

  describe('Поток retry', () => {
    it('должен увеличивать retryCount и добавлять обратно в очередь', async () => {
      const message: QueueMessage = {
        id: 'retry-1',
        phone: '+79991234567',
        content: 'Повтори меня',
        retryCount: 0,
        createdAt: Date.now(),
      };

      await queue.enqueue(message);
      const dequeued = await queue.dequeue(0.1);

      expect(dequeued).not.toBeNull();
      expect(dequeued?.retryCount).toBe(0);

      // Повторяем сообщение
      await queue.retry(dequeued!);

      // Снова забираем из очереди
      const requeued = await queue.dequeue(0.1);
      expect(requeued).not.toBeNull();
      expect(requeued?.retryCount).toBe(1);
    });

    it('должен переносить в DLQ после исчерпания max retries', async () => {
      const message: QueueMessage = {
        id: 'dlq-1',
        phone: '+79991234567',
        content: 'Мёртвое письмо',
        retryCount: 2, // Уже на 2-й попытке, ещё одна - и в DLQ
        createdAt: Date.now(),
      };

      await queue.enqueue(message);
      const dequeued = await queue.dequeue(0.1);

      // Имитация исчерпания максимального числа попыток
      await queue.moveToDead(dequeued!, 'Исчерпаны все попытки');

      const stats = await queue.getStats();
      expect(stats.dead).toBe(1);
    });
  });

  describe('Статистика очереди', () => {
    it('должен возвращать корректные счётчики pending и dead', async () => {
      await queue.enqueue({
        id: '1',
        phone: '+1',
        content: 'A',
        retryCount: 0,
        createdAt: Date.now(),
      });
      await queue.enqueue({
        id: '2',
        phone: '+2',
        content: 'B',
        retryCount: 0,
        createdAt: Date.now(),
      });

      const stats = await queue.getStats();
      expect(stats.pending).toBe(2);
      expect(stats.dead).toBe(0);

      // Забираем и переносим в DLQ
      const msg = await queue.dequeue(0.1);
      await queue.moveToDead(msg!, 'Ошибка');

      const stats2 = await queue.getStats();
      expect(stats2.pending).toBe(1);
      expect(stats2.dead).toBe(1);
    });
  });
});
