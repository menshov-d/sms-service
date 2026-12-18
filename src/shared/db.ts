import { MikroORM, EntityManager } from '@mikro-orm/core';
import ormConfig from '../mikro-orm.config';
import { logger } from './logger';

// Примечание: в @mikro-orm 7.2.13 есть баг типизации (ISchemaGenerator vs
// SqlSchemaGenerator), из-за которого драйвер-специфичный конфиг не совместим
// с generic-сигнатурой MikroORM.init. Приводим конфиг к ожидаемому типу, чтобы
// обойти проблему, не теряя типобезопасность остального кода.
let orm: MikroORM | null = null;

/** Подключиться к PostgreSQL через MikroORM. */
export async function connectToDb(): Promise<MikroORM> {
  if (orm) return orm;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  orm = await MikroORM.init(ormConfig as any);
  logger.info('Подключено к PostgreSQL');
  return orm;
}

/** Получить свежий EntityManager. */
export function getDb(): EntityManager {
  if (!orm) {
    throw new Error('MikroORM не подключён. Вызовите connectToDb() сначала.');
  }
  return orm.em.fork();
}

/** Закрыть подключение. */
export async function closeDb(): Promise<void> {
  if (orm) {
    await orm.close();
    orm = null;
    logger.info('Подключение к PostgreSQL закрыто');
  }
}
