import { UnderscoreNamingStrategy } from '@mikro-orm/core';
import { defineConfig } from '@mikro-orm/postgresql';
import { config } from './config';

/**
 * Единый источник конфигурации MikroORM.
 * Используется как CLI (`mikro-orm --config ./src/mikro-orm.config.ts`),
 * так и приложением через `src/shared/db.ts`.
 */
export default defineConfig({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  dbName: config.db.name,
  entities: ['./dist/src/entities'],
  entitiesTs: ['./src/entities'],
  debug: process.env.NODE_ENV !== 'production',
  namingStrategy: UnderscoreNamingStrategy,
  discovery: {
    warnWhenNoEntities: true,
  },
  migrations: {
    path: './dist/migrations',
    pathTs: './migrations',
    glob: '!(*.d).{js,ts}',
    transactional: true,
    allOrNothing: true,
    emit: 'ts',
  },
});
