import {
  RetryConfig,
  defaultRetryConfig,
  calculateDelay,
  sleep,
  retry,
} from '../../src/shared/retry-policy';

describe('RetryPolicy', () => {
  describe('calculateDelay', () => {
    it('должен возвращать экспоненциальную задержку', () => {
      const config: RetryConfig = {
        maxAttempts: 5,
        baseDelayMs: 1000,
      };
      expect(calculateDelay(config, 1)).toBe(1000);
      expect(calculateDelay(config, 2)).toBe(2000);
      expect(calculateDelay(config, 3)).toBe(4000);
      expect(calculateDelay(config, 4)).toBe(8000);
      expect(calculateDelay(config, 5)).toBe(16000);
    });

    it('должен ограничивать задержку по maxDelayMs', () => {
      const config: RetryConfig = {
        maxAttempts: 5,
        baseDelayMs: 1000,
        maxDelayMs: 5000,
      };
      expect(calculateDelay(config, 1)).toBe(1000);
      expect(calculateDelay(config, 4)).toBe(5000); // 8000 ограничено
      expect(calculateDelay(config, 5)).toBe(5000); // 16000 ограничено
    });

    it('должен добавлять jitter при включении', () => {
      const config: RetryConfig = {
        maxAttempts: 3,
        baseDelayMs: 1000,
        jitter: true,
      };
      const delay = calculateDelay(config, 1);
      // С jitter 20% от 1000мс: диапазон [800, 1200]
      expect(delay).toBeGreaterThanOrEqual(800);
      expect(delay).toBeLessThanOrEqual(1200);
    });

    it('не должен добавлять jitter при отключении', () => {
      const config: RetryConfig = {
        maxAttempts: 3,
        baseDelayMs: 1000,
        jitter: false,
      };
      expect(calculateDelay(config, 1)).toBe(1000);
      expect(calculateDelay(config, 2)).toBe(2000);
    });
  });

  describe('retry', () => {
    it('должен succeed с первой попытки', async () => {
      let calls = 0;
      const fn = jest.fn().mockImplementation(async () => {
        calls++;
        return 'успех';
      });

      const result = await retry(fn, defaultRetryConfig);
      expect(result).toBe('успех');
      expect(calls).toBe(1);
    });

    it('должен повторять при ошибке и succeed на 3-й попытке', async () => {
      let calls = 0;
      const fn = jest.fn().mockImplementation(async () => {
        calls++;
        if (calls < 3) throw new Error('Временная ошибка');
        return 'успех';
      });

      const onRetry = jest.fn();
      const result = await retry(fn, { ...defaultRetryConfig, maxAttempts: 5 }, onRetry);

      expect(result).toBe('успех');
      expect(calls).toBe(3);
      expect(onRetry).toHaveBeenCalledTimes(2);
      expect(onRetry).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Временная ошибка' }),
        1,
        expect.any(Number)
      );
    });

    it('должен выбрасывать ошибку после исчерпания maxAttempts', async () => {
      const fn = jest.fn().mockRejectedValue(new Error('Постоянная ошибка'));
      const config = { ...defaultRetryConfig, maxAttempts: 3 };

      await expect(retry(fn, config)).rejects.toThrow('Постоянная ошибка');
      expect(fn).toHaveBeenCalledTimes(3);
    });

    it('должен использовать кастомный onRetry callback', async () => {
      const fn = jest.fn().mockRejectedValue(new Error('Ошибка'));
      const onRetry = jest.fn();
      const config = { ...defaultRetryConfig, maxAttempts: 2 };

      try {
        await retry(fn, config, onRetry);
      } catch {
        // ожидаемо
      }

      expect(onRetry).toHaveBeenCalledTimes(1);
      expect(onRetry).toHaveBeenCalledWith(expect.any(Error), 1, expect.any(Number));
    });
  });

  describe('sleep', () => {
    it('должен завершаться через указанное время', async () => {
      const start = Date.now();
      await sleep(50);
      const elapsed = Date.now() - start;
      expect(elapsed).toBeGreaterThanOrEqual(45);
      expect(elapsed).toBeLessThanOrEqual(150);
    });
  });
});
