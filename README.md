# SMS Gateway Service

SMS-шлюз для отправки сообщений через SMPP-протокол. Поддерживает прямую отправку, отправку по шаблонам с параметрами и асинхронную очередь.


## Архитектура

```
Клиент → HTTP API → Controller → Service → SMPP/Redis/PostgreSQL
                                     ↘ Queue Processor → SMPP
```

- **Express.js** — REST API
- **PostgreSQL + MikroORM** — хранение SMS, шаблонов, параметров
- **Redis** — очередь сообщений с DLQ и retry
- **SMPP** — протокол отправки через оператора связи

Подробное описание алгоритма работы сервиса — в
[`docs/architecture.md`](docs/architecture.md).

## Структура проекта

```
├── config/
│   └── mikro-orm.config.ts    # реэкспорт единой ORM-конфигурации
├── migrations/                # миграции MikroORM
├── src/
│   ├── config.ts              # env vars (DB, Redis, SMPP)
│   ├── mikro-orm.config.ts    # единый ORM конфиг
│   ├── entities/              # MikroORM сущности
│   ├── shared/                # утилиты (db, logger, swagger, validator, ...)
│   ├── services/              # бизнес-логика (sms, template, queue)
│   ├── controllers/           # обработчики запросов
│   ├── middleware/            # rate-limit
│   ├── routes.ts              # маршруты
│   ├── app.ts                 # Express init
│   └── server.ts              # точка входа
├── tests/
│   ├── jest.config.ts         # тестовая конфигурация
│   └── *.test.ts              # тесты
├── .github/workflows/ci.yml   # CI (install → lint → build → test)
├── eslint.config.mjs          # ESLint (flat config)
├── .env.example               # шаблон переменных окружения
├── tsconfig.json              # базовая TS конфигурация
├── tsconfig.prod.json         # prod профиль
├── tsconfig.test.json         # test профиль
├── Dockerfile
└── docker-compose.yml
```

## Запуск

```bash
# 1. Запуск через Docker Compose (миграции применяются автоматически при старте)
docker-compose up -d

# 2. Локальная разработка
cp .env.example .env           # заполнить значения
npm install
npm run migrate                # применить миграции к БД
npm run dev

# 3. Сборка и запуск
npm run build
npm start

# 4. Качество и тесты
npm test
npm run test:coverage
npm run lint
npm run format:check
```

> Требуется Node.js 22+ (MikroORM v7 поставляется как ESM-only, используется `require(esm)`).

## Переменные окружения

Все параметры читаются из переменных окружения. Скопируйте шаблон и заполните значения:

```bash
cp .env.example .env
```

Файл `.env` не коммитится в git (см. `.gitignore`). Значения по умолчанию —
тестовые плейсхолдеры; в production задайте реальные значения через окружение.

| Переменная | По умолчанию (dev) | Описание |
|------------|--------------------|----------|
| `DB_HOST` | `localhost` | Хост PostgreSQL |
| `DB_PORT` | `5432` | Порт PostgreSQL |
| `DB_USER` | `postgres` | Пользователь БД |
| `DB_PASSWORD` | `postgres` | Пароль БД |
| `DB_NAME` | `sms-service` | Имя БД |
| `REDIS_URL` | `redis://localhost:6379` | Redis |
| `PORT` | `1344` | Порт сервера |
| `SMPP_LOGIN` | `test_login` | Логин SMPP |
| `SMPP_PASSWORD` | `test_password` | Пароль SMPP |
| `SMPP_ALPHA` | `TEST` | Имя отправителя |
| `SMPP_HOST` | `localhost` | Хост SMPP |
| `SMPP_PORT` | `2775` | Порт SMPP |
| `SEND_WINDOW_START` | — | Начало окна отправки (часы, 0–23) |
| `SEND_WINDOW_END` | — | Конец окна отправки (часы, 0–23) |
| `ALLOWED_ORIGINS` | — | Разрешённые origin через запятую для CORS |

> Значения по умолчанию — **тестовые плейсхолдеры** для локальной разработки.
> Не используйте их в production.

> Окно отправки: если задано, сообщения отправляются только в указанный период.
> Пример: `SEND_WINDOW_START=8&SEND_WINDOW_END=18` — отправка только 8:00–18:00.
> Если не задано — отправка без ограничений.

---

## API Reference

Базовый URL: `http://localhost:1344/api`

Интерактивная документация (OpenAPI/Swagger UI): `http://localhost:1344/api/docs`

### Health Check

```
GET /health
```

**Ответ 200:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T10:00:00.000Z",
  "uptime": 3600
}
```

---

### Шаблоны

#### Получить все активные шаблоны

```
GET /api/templates
```

**Ответ 200:**
```json
[
  {
    "key": "welcome",
    "body": "Hello {name}, your code is {code}",
    "active": true,
    "createdAt": "2024-01-01T10:00:00.000Z",
    "updatedAt": "2024-01-01T10:00:00.000Z"
  }
]
```

#### Получить шаблон по ключу

```
GET /api/templates/:key
```

**Ответ 200:**
```json
{
  "key": "welcome",
  "body": "Hello {name}, your code is {code}",
  "active": true,
  "createdAt": "2024-01-01T10:00:00.000Z",
  "updatedAt": "2024-01-01T10:00:00.000Z"
}
```

**Ответ 404:**
```json
{ "error": "Template not found" }
```

#### Создать шаблон

```
POST /api/templates
Content-Type: application/json

{
  "key": "welcome",
  "body": "Hello {name}, your code is {code}",
  "active": true
}
```

**Правила:**
- `key` — уникальный идентификатор, только `a-zA-Z0-9_-`
- `body` — текст шаблона с параметрами `{param}`
- `active` — опционально, по умолчанию `true`

**Ответ 201:**
```json
{
  "key": "welcome",
  "body": "Hello {name}, your code is {code}",
  "active": true,
  "createdAt": "2024-01-01T10:00:00.000Z",
  "updatedAt": "2024-01-01T10:00:00.000Z"
}
```

#### Обновить шаблон

```
PUT /api/templates/:key
Content-Type: application/json

{
  "body": "Hello {name}, your new code is {code}",
  "active": false
}
```

**Ответ 200:** обновлённый шаблон

#### Удалить шаблон

```
DELETE /api/templates/:key
```

**Ответ 200:**
```json
{ "deleted": true }
```

---

### Отправка SMS

#### Отправить напрямую

```
POST /api/sms/direct
Content-Type: application/json

{
  "phone": "+79991234567",
  "content": "Hello from SMS Gateway"
}
```

**Правила валидации:**
- `phone` — международный формат, 7–17 символов (`+`, `-`, `()`, пробелы)
- `content` — до 1000 символов

**Ответ 200:**
```json
{
  "success": true,
  "messageId": "abc123",
  "smscount": 1
}
```

**Ответ 400:**
```json
{
  "errors": [
    { "field": "phone", "message": "Invalid phone format" }
  ]
}
```

#### Отправить по шаблону

```
POST /api/sms/template
Content-Type: application/json

{
  "phone": "+79991234567",
  "templateKey": "welcome",
  "params": {
    "name": "Alice",
    "code": "1234"
  }
}
```

**Ответ 200:**
```json
{
  "success": true,
  "messageId": "abc123",
  "smscount": 1
}
```

#### Отправить в очередь

```
POST /api/sms/queue
Content-Type: application/json

{
  "phone": "+79991234567",
  "content": "Hello from queue"
}
```

Сообщение помещается в Redis-очередь и отправляется фоновым воркером.
При ошибке SMPP сообщение возвращается в очередь с увеличением `retryCount`
(до 3 попыток). Если все попытки исчерпаны — сообщение попадает в DLQ
(Dead Letter Queue), а в БД сохраняется статус `failed`.

**Ответ 200:**
```json
{
  "queued": true,
  "success": true,
  "messageId": "abc123",
  "smscount": 1
}
```

---

## Лимиты

| Лимит | Значение |
|-------|----------|
| Global | 100 запросов / 15 минут на IP |
| SMS endpoints | 10 запросов / 1 минуту на IP |

При превышении возвращается `429 Too Many Requests`.

## Статусы SMS

| Статус | Описание |
|--------|----------|
| `pending` | Ожидает отправки |
| `sent` | Успешно отправлена |
| `failed` | Ошибка отправки |
| `queued` | В очереди |

## Очередь и retry

Сообщения обрабатываются фоновым воркером (единый последовательный цикл):

1. Проверка окна отправки (если настроено) — вне окна воркер ждёт, не забирая сообщения из очереди
2. `BRPOP` из Redis-очереди (FIFO: `LPUSH` + `BRPOP`)
3. Отправка через SMPP
4. Сохранение результата в PostgreSQL (`sent` / `failed`)
5. При ошибке — возврат в очередь с увеличением `retryCount` (до 3 попыток)
6. При исчерпании попыток — перенос в DLQ

При graceful shutdown воркер корректно останавливается, а незавершённое
сообщение возвращается в очередь.

### Модуль retry-policy

В `src/shared/retry-policy.ts` есть утилита повторных попыток с exponential
backoff и jitter — доступна для использования в других частях сервиса.

| Стратегия | Формула задержки |
|-----------|------------------|
| `constant` | фиксированная задержка |
| `linear` | baseDelay × attempt |
| `exponential` | baseDelay × 2^(attempt-1) |
