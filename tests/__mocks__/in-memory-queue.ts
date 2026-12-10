/**
 * In-memory Redis mock for queue integration tests.
 * Simulates Redis list operations (LPUSH, BRPOP, LLEN) without a real Redis server.
 */

export interface QueueMessage {
  id: string;
  phone: string;
  content: string;
  templateKey?: string;
  retryCount: number;
  createdAt: number;
}

class InMemoryQueue {
  private mainQueue: string[] = [];
  private deadQueue: string[] = [];
  private maxRetries = 3;

  async enqueue(message: QueueMessage): Promise<void> {
    // RPUSH — добавляем в конец (FIFO)
    this.mainQueue.push(JSON.stringify(message));
  }

  async dequeue(timeout = 2): Promise<QueueMessage | null> {
    // Имитация блокирующего ожидания
    await new Promise((resolve) => setTimeout(resolve, timeout * 100));
    if (this.mainQueue.length === 0) return null;
    // LPOP — забираем с начала (FIFO)
    const raw = this.mainQueue.shift()!;
    return JSON.parse(raw);
  }

  async moveToDead(message: QueueMessage, reason: string): Promise<void> {
    this.deadQueue.push(JSON.stringify({ ...message, reason }));
  }

  async retry(message: QueueMessage): Promise<QueueMessage> {
    const updated = { ...message, retryCount: message.retryCount + 1 };
    await this.enqueue(updated);
    return updated;
  }

  async getStats(): Promise<{ pending: number; dead: number }> {
    return {
      pending: this.mainQueue.length,
      dead: this.deadQueue.length,
    };
  }

  async clear(): Promise<void> {
    this.mainQueue = [];
    this.deadQueue = [];
  }

  get maxRetriesCount(): number {
    return this.maxRetries;
  }
}

export default InMemoryQueue;
