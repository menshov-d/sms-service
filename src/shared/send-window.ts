import { config } from '../config';

/**
 * Проверяет, находится ли текущее время в разрешённом окне отправки.
 * Если window не настроен — всегда возвращает true.
 */
export function isInSendWindow(): boolean {
  if (config.sendWindowStart === undefined || config.sendWindowEnd === undefined) {
    return true; // нет ограничений
  }
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const startMinutes = config.sendWindowStart * 60;
  const endMinutes = config.sendWindowEnd * 60;
  if (startMinutes <= endMinutes) {
    // Обычный случай: 8:00–18:00
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }
  // Переход через полночь: 22:00–6:00
  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

/**
 * Возвращает время до следующего разрешения отправки (в мс).
 * Если window не настроен — возвращает 0.
 */
export function getTimeUntilWindow(): number {
  if (!isInSendWindow()) {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const startMinutes = config.sendWindowStart! * 60;
    const endMinutes = config.sendWindowEnd! * 60;
    let targetMinutes: number;
    if (startMinutes <= endMinutes) {
      // 8:00–18:00 — ждём начала следующего окна
      targetMinutes = startMinutes + (currentMinutes < startMinutes ? 0 : 1440);
    } else {
      // 22:00–6:00 — ждём начала следующего окна
      targetMinutes = startMinutes + (currentMinutes < startMinutes ? 0 : 1440);
    }
    const diff = targetMinutes - currentMinutes;
    return Math.max(0, diff * 60 * 1000);
  }
  return 0;
}
