/**
 * Политика повторных попыток при ошибках.
 * Использует exponential backoff с jitter.
 */

export interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs?: number;
  jitter?: boolean;
  onRetry?: (error: Error, attempt: number, delayMs: number) => void;
}

export const defaultRetryConfig: RetryConfig = {
  maxAttempts: 3,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  jitter: true,
};

/**
 * Вычисляет задержку для указанной попытки.
 * Формула: baseDelayMs * 2^(attempt-1), ограничен maxDelayMs.
 */
export function calculateDelay(config: RetryConfig, attempt: number): number {
  let delay = config.baseDelayMs * Math.pow(2, attempt - 1);
  // Ограничение по maxDelayMs
  if (config.maxDelayMs && delay > config.maxDelayMs) {
    delay = config.maxDelayMs;
  }
  // Добавляем jitter для предотвращения "стадного эффекта"
  if (config.jitter) {
    const jitterAmount = delay * 0.2; // +/-20%
    delay += (Math.random() - 0.5) * 2 * jitterAmount;
  }
  return Math.max(0, Math.round(delay));
}

/**
 * Задержка на указанное количество миллисекунд.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Выполняет async-функцию с логикой повторных попыток.
 * При ошибке повторяет с вычисленной задержкой между попытками.
 */
export async function retry<T>(
  fn: () => Promise<T>,
  config: RetryConfig,
  onRetry?: (error: Error, attempt: number, delayMs: number) => void
): Promise<T> {
  let lastError: Error = new Error('Unknown error');
  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      // Последняя попытка - не повторять
      if (attempt === config.maxAttempts) {
        break;
      }
      const delayMs = calculateDelay(config, attempt);
      onRetry?.(lastError, attempt, delayMs);
      await sleep(delayMs);
    }
  }
  throw lastError;
}
