import InMemoryQueue from '../__mocks__/in-memory-queue';
import { QueueProcessor } from '../../src/services/queue-processor';
import { sendSms } from '../../src/services/sms-service';
import { getDb } from '../../src/shared/db';
import { QueueMessage, SmsStatus } from '../../src/types';

jest.mock('../../src/services/sms-service', () => ({
  sendSms: jest.fn(),
  calculateSmsCount: jest.fn(() => 1),
}));
// Сущность MikroORM тянет ESM-декораторы, недоступные в CJS-окружении jest —
// подменяем простой реализацией с теми же полями.
jest.mock('../../src/entities/Sms', () => ({
  Sms: class {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(data?: Record<string, any>) {
      Object.assign(this, data);
    }
  },
}));
jest.mock('../../src/shared/db', () => ({
  getDb: jest.fn(),
}));
jest.mock('../../src/shared/send-window', () => ({
  isInSendWindow: jest.fn(() => true),
  getTimeUntilWindow: jest.fn(() => 0),
}));

const mockedSendSms = sendSms as jest.MockedFunction<typeof sendSms>;
const mockedGetDb = getDb as jest.MockedFunction<typeof getDb>;

describe('QueueProcessor.handleMessage', () => {
  let queue: InMemoryQueue;
  let em: { persist: jest.Mock; flush: jest.Mock };

  const baseMessage: QueueMessage = {
    id: '1',
    phone: '+79991234567',
    content: 'Привет',
    retryCount: 0,
    createdAt: Date.now(),
  };

  beforeEach(() => {
    queue = new InMemoryQueue();
    em = { persist: jest.fn(), flush: jest.fn().mockResolvedValue(undefined) };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockedGetDb.mockReturnValue(em as any);
    mockedSendSms.mockReset();
  });

  it('сохраняет статус SENT при успешной отправке', async () => {
    mockedSendSms.mockResolvedValue({ success: true, messageId: 'm1', smscount: 1 });

    const processor = new QueueProcessor(queue as never);
    await processor.handleMessage({ ...baseMessage });

    expect(em.persist).toHaveBeenCalledTimes(1);
    const saved = em.persist.mock.calls[0][0];
    expect(saved.status).toBe(SmsStatus.SENT);

    const stats = await queue.getStats();
    expect(stats.pending).toBe(0);
    expect(stats.dead).toBe(0);
  });

  it('возвращает сообщение в очередь при ошибке (retry)', async () => {
    mockedSendSms.mockResolvedValue({ success: false, error: 'boom' });

    const processor = new QueueProcessor(queue as never);
    await processor.handleMessage({ ...baseMessage, retryCount: 0 });

    const stats = await queue.getStats();
    expect(stats.pending).toBe(1);
    expect(stats.dead).toBe(0);
  });

  it('переносит в DLQ и сохраняет FAILED после исчерпания попыток', async () => {
    mockedSendSms.mockResolvedValue({ success: false, error: 'boom' });

    const processor = new QueueProcessor(queue as never);
    await processor.handleMessage({ ...baseMessage, retryCount: 3 });

    const stats = await queue.getStats();
    expect(stats.dead).toBe(1);

    const saved = em.persist.mock.calls[0][0];
    expect(saved.status).toBe(SmsStatus.FAILED);
  });
});
