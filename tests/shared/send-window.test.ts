import { isInSendWindow, getTimeUntilWindow } from '../../src/shared/send-window';

// Мокаем config по умолчанию
jest.mock('../../src/config', () => ({
  config: {
    sendWindowStart: undefined,
    sendWindowEnd: undefined,
  },
}));

describe('SendWindow', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.useRealTimers();
  });

  describe('isInSendWindow', () => {
    it('должен возвращать true, когда окно не настроено', () => {
      const result = isInSendWindow();
      expect(result).toBe(true);
    });

    it('должен возвращать true, когда текущее время внутри окна (8:00–18:00)', () => {
      const mockDate = new Date('2024-01-01T10:30:00'); // 10:30

      jest.useFakeTimers();
      jest.setSystemTime(mockDate);

      jest.doMock('../../src/config', () => ({
        config: {
          sendWindowStart: 8,
          sendWindowEnd: 18,
        },
      }));

      const { isInSendWindow: checkWindow } = require('../../src/shared/send-window');
      const result = checkWindow();

      expect(result).toBe(true);

      jest.useRealTimers();
    });

    it('должен возвращать false, когда текущее время вне окна', () => {
      const mockDate = new Date('2024-01-01T22:30:00'); // 22:30

      jest.useFakeTimers();
      jest.setSystemTime(mockDate);

      jest.doMock('../../src/config', () => ({
        config: {
          sendWindowStart: 8,
          sendWindowEnd: 18,
        },
      }));

      const { isInSendWindow: checkWindow } = require('../../src/shared/send-window');
      const result = checkWindow();

      expect(result).toBe(false);

      jest.useRealTimers();
    });

    it('должен обрабатывать окно через полночь (22:00–6:00)', () => {
      const mockDate = new Date('2024-01-01T23:00:00'); // 23:00 — внутри окна

      jest.useFakeTimers();
      jest.setSystemTime(mockDate);

      jest.doMock('../../src/config', () => ({
        config: {
          sendWindowStart: 22,
          sendWindowEnd: 6,
        },
      }));

      const { isInSendWindow: checkWindow } = require('../../src/shared/send-window');
      const result = checkWindow();

      expect(result).toBe(true);

      jest.useRealTimers();
    });
  });

  describe('getTimeUntilWindow', () => {
    it('должен возвращать 0, когда окно не настроено', () => {
      const result = getTimeUntilWindow();
      expect(result).toBe(0);
    });

    it('должен возвращать 0, когда текущее время внутри окна', () => {
      const mockDate = new Date('2024-01-01T10:00:00'); // 10:00 — внутри 8–18

      jest.useFakeTimers();
      jest.setSystemTime(mockDate);

      jest.doMock('../../src/config', () => ({
        config: {
          sendWindowStart: 8,
          sendWindowEnd: 18,
        },
      }));

      const { getTimeUntilWindow: getTime } = require('../../src/shared/send-window');
      const result = getTime();

      expect(result).toBe(0);

      jest.useRealTimers();
    });
  });
});
