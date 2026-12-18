# Архитектура и алгоритм работы сервиса SMS Gateway (smsms)

Документ описывает, как устроен и как работает сервис: от запуска процесса до
обработки HTTP-запросов, отправки SMS через SMPP, работы очереди, ретраев, DLQ,
сохранения в БД и корректной остановки.

---

## 1. Обзор компонентов

| Компонент       | Файл                                         | Назначение                                                                         |
|-----------------|----------------------------------------------|------------------------------------------------------------------------------------|
| Точка входа     | [`src/server.ts`](../src/server.ts)          | Инициализация, запуск воркера и HTTP-сервера, graceful shutdown                    |
| HTTP-приложение | [`src/app.ts`](../src/app.ts)                | Middleware, маршруты, Swagger, обработка ошибок                                    |
| Маршруты        | [`src/routes.ts`](../src/routes.ts)          | Определение эндпоинтов и лимитеров                                                 |
| Контроллеры     | [`src/controllers/*.ts`](../src/controllers) | Валидация запроса, вызов сервисов, формирование ответа                             |
| Сервисы         | [`src/services/*.ts`](../src/services)       | Бизнес-логика: шаблоны, SMPP, очередь                                              |
| Общие утилиты   | [`src/shared/*.ts`](../src/shared)           | БД, Redis-очередь, логгер, валидатор, шаблонизатор, окно отправки, ошибки, Swagger |
| Сущности        | [`src/entities/*.ts`](../src/entities)       | Модели MikroORM                                                                    |
| Конфигурация    | [`src/config.ts`](../src/config.ts)          | Чтение переменных окружения                                                        |
| Миграции        | [`migrations/`](../migrations)               | Схема БД                                                                           |

Поток данных:

```mermaid
---
id: 55a50740-a9fc-45c4-885f-7f078c6c0758
---
flowchart LR
    Client[Клиент] --> API[Express HTTP API]
    API --> C[Controllers]
    C --> S[Services]
    S --> DB[(PostgreSQL)]
    S --> Q[(Redis Queue)]
    Q --> W[Queue Worker]
    W --> SMPP[SMPP оператора]
    W --> DB
```

---

## 2. Запуск сервиса

Алгоритм [`src/server.ts`](../src/server.ts):

1. `connectToDb()` — инициализация MikroORM и подключение к PostgreSQL ([`src/shared/db.ts`](../src/shared/db.ts)).
2. `getQueueService()` — создание единого Redis-клиента ([`src/shared/queue-service.ts`](../src/shared/queue-service.ts)).
3. `startQueueProcessor(queue)` — запуск фонового воркера очереди ([`src/services/queue-processor.ts`](../src/services/queue-processor.ts)).
4. `createApp()` + `app.listen(config.port)` — запуск HTTP-сервера ([`src/app.ts`](../src/app.ts)).
5. Регистрация обработчиков `SIGTERM`, `SIGINT`, `unhandledRejection`, `uncaughtException`.

```mermaid
---
id: b50250e9-ebbf-4178-a66b-57b7212ff185
---
sequenceDiagram
    participant Main as server.ts
    participant DB as PostgreSQL
    participant Redis
    participant W as QueueProcessor
    participant HTTP as HTTP Server

    Main->>DB: connectToDb()
    DB-->>Main: MikroORM готов
    Main->>Redis: getQueueService()
    Main->>W: startQueueProcessor(queue)
    Main->>HTTP: createApp().listen(port)
```

---

## 3. HTTP-слой

Приложение [`src/app.ts`](../src/app.ts) собирается в порядке:

1. `app.set('trust proxy', 1)` — корректный `req.ip` за reverse-proxy.
2. `helmet()` — защитные HTTP-заголовки.
3. `cors(buildCorsOptions())` — origin из `ALLOWED_ORIGINS`; если не задано, в production CORS выключен, в dev/test — разрешены все.
4. Middleware логирования: по событию `finish` пишет метод, путь, статус, длительность через winston.
5. `express.json({ limit: '100kb' })` и `express.urlencoded(...)`.
6. Swagger UI на `/api/docs`.
7. Маршруты на `/api`.
8. `GET /health` — статус, timestamp, uptime.
9. 404-обработчик.
10. Обработчик ошибок: если `err instanceof AppError` — возвращается его `status` и `message`, иначе 500 и лог.

Маршруты [`src/routes.ts`](../src/routes.ts):

| Метод  | Путь                  | Лимитер | Контроллер       |
|--------|-----------------------|---------|------------------|
| GET    | `/api/templates`      | global  | `getAll`         |
| GET    | `/api/templates/:key` | global  | `getByKey`       |
| POST   | `/api/templates`      | global  | `create`         |
| PUT    | `/api/templates/:key` | global  | `update`         |
| DELETE | `/api/templates/:key` | global  | `remove`         |
| POST   | `/api/sms/direct`     | sms     | `sendDirect`     |
| POST   | `/api/sms/template`   | sms     | `sendByTemplate` |
| POST   | `/api/sms/queue`      | sms     | `sendToQueue`    |

Лимитеры ([`src/middleware/rate-limit.ts`](../src/middleware/rate-limit.ts)):
global — 100/15 мин на IP, sms — 10/1 мин на IP.

---

## 4. Сценарии обработки запросов

### 4.1. Прямая отправка `POST /api/sms/direct`

```mermaid
sequenceDiagram
    participant C as Client
    participant Ctrl as sms-controller
    participant V as Validator
    participant S as sms-service
    participant SMPP

    C->>Ctrl: { phone, content }
    Ctrl->>V: sendSms(body)
    alt валидация не пройдена
        Ctrl-->>C: 400 { errors }
    else ok
        Ctrl->>S: sendSms(phone, content)
        S->>SMPP: submit_sm
        SMPP-->>S: pdu
        S-->>Ctrl: { success, messageId, smscount | error }
        Ctrl-->>C: 200 SmsResult
    end
```

- [`src/controllers/sms-controller.ts`](../src/controllers/sms-controller.ts) — валидация через `Validator.sendSms`, затем `sendSms`.
- Валидация: телефон `^\+?[0-9]{7,15}$` после удаления `пробелов, скобок, дефисов`; `content` обязателен и ≤ 1000 символов 
([`src/shared/validator.ts`](../src/shared/validator.ts)).

### 4.2. Отправка по шаблону `POST /api/sms/template`

1. Валидация `Validator.templateSms` (телефон, `templateKey`, `params` — объект).
2. `templateService.render(templateKey, params)`:
   - если шаблон не найден — `NotFoundError` → 404;
   - [`src/shared/template-engine.ts`](../src/shared/template-engine.ts) подставляет `{param}`; если какого-то параметра нет — возвращает `missingParams`.
3. При `missingParams` → 400.
4. Иначе `sendSms(phone, content)` → результат отправки.

### 4.3. Отправка в очередь `POST /api/sms/queue`

1. Валидация `Validator.sendSms`.
2. `getQueueService().enqueue({ id, phone, content, retryCount: 0, createdAt })` (Redis `LPUSH` в `sms:queue`).
3. Ответ `200 { queued: true, success: true, messageId, smscount }`.

Далее сообщение обрабатывается фоновым воркером (раздел 6).

### 4.4. CRUD шаблонов

- [`src/services/template-service.ts`](../src/services/template-service.ts) работает через MikroORM.
- При создании шаблон сохраняется, а из тела извлекаются параметры (`TemplateEngine.extractParameters`) и сохраняются как `TemplateParameter`.
- При обновлении тела старые параметры удаляются и создаются заново.
- Дубликат `key` → `ConflictError` → 409.
- Ответы сериализуются в DTO (`serialize` из MikroORM), удаление возвращает `200 { deleted: true }`.

---

## 5. SMPP-клиент

[`src/services/sms-service.ts`](../src/services/sms-service.ts) реализует класс `SmppClient` с одной переиспользуемой transceiver-сессией.

Алгоритм получения сессии `getSession()`:

1. Если сессия уже есть — вернуть её.
2. Иначе создать соединение и выполнить `bind_transceiver`.
3. Если bind успешен — повесить обработчики и закэшировать сессию.
4. При ошибке соединения/close до bind — отклонить промис.

Обработчики сессии:

- `close` / `error` — сбрасывают кэш сессии (следующий вызов пересоздаст её);
- `deliver_sm` — логирует квитанцию и отвечает `deliver_sm_resp` (требование SMPP).

Поддержание сессии:

- после успешного `bind` запускается периодический `enquire_link` (каждые 30 с) —
  keep-alive, позволяющий вовремя заметить «мёртвое» соединение;
- при ошибке `enquire_link` или разрыве сессия сбрасывается и пересоздаётся при
  следующей отправке (таймер keep-alive при этом останавливается).

Отправка `send(phone, content)`:

1. Получить сессию (ошибка → `{ success: false, error }`).
2. Вызвать `submit_sm` с `registered_delivery: 1`.
3. Таймаут 15 с — при превышении вернуть ошибку.
4. При `command_status === 0` — `{ success: true, messageId, smscount }`, иначе `{ success: false, error }`.
5. При исключении — сбросить сессию.

Расчёт сегментов `calculateSmsCount`:

- GSM-7 (только ASCII): 1 сегмент ≤ 160, далее по 153;
- UCS-2 (кириллица и пр.): 1 сегмент ≤ 70, далее по 67.

---

## 6. Очередь, ретраи и DLQ

### 6.1. Redis-структуры

[`src/shared/queue-service.ts`](../src/shared/queue-service.ts):

| Ключ        | Тип  | Назначение                                |
|-------------|------|-------------------------------------------|
| `sms:queue` | List | Основная FIFO-очередь (`LPUSH` + `BRPOP`) |
| `sms:dead`  | List | DLQ (Dead Letter Queue)                   |

Методы: `enqueue` (LPUSH), `dequeue` (BRPOP с таймаутом), `retry` (`retryCount++` и обратно в очередь), `moveToDead`, `getStats`, `clear`, `close`.
Лимит попыток — `maxRetries = 3`.

### 6.2. Воркер

[`src/services/queue-processor.ts`](../src/services/queue-processor.ts), класс`QueueProcessor`, единый последовательный цикл:

```mermaid
flowchart TD
    A[Начало итерации] --> B{В окне отправки?}
    B -- нет --> C[Пауза до начала окна, максимум 30с]
    C --> A
    B -- да --> D[BRPOP из sms:queue, таймаут 2с]
    D --> E{Сообщение получено?}
    E -- нет --> A
    E -- да --> F{Воркер остановлен?}
    F -- да --> G[Вернуть сообщение в очередь и выйти]
    F -- нет --> H[handleMessage]
    H --> I{Отправка успешна?}
    I -- да --> J[Сохранить SENT в БД]
    I -- нет --> K{attempts <= maxRetries?}
    K -- да --> L[retry: retryCount++ и в очередь]
    K -- нет --> M[moveToDead + сохранить FAILED]
    J --> A
    L --> A
    M --> A
```

Детали:

- **Окно отправки** ([`src/shared/send-window.ts`](../src/shared/send-window.ts)): если `SEND_WINDOW_START`/`SEND_WINDOW_END` не заданы — ограничений нет. Вне окна
  воркер ждёт (прерываемый сон), **не забирая** сообщения из очереди — это устраняет busy-loop.
- **Попытки**: `attempts = retryCount + 1`. Если `attempts <= maxRetries` — сообщение возвращается в очередь с увеличенным `retryCount`; иначе — в DLQ.
- **Сохранение результата**: создаётся сущность `Sms` со статусом `sent`/`failed`, `smscount`, `messageId`, `error`, `dateSend` (при успехе).
- **Остановка**: `stop()` выставляет флаг, дожидается текущей итерации; если сообщение было извлечено, но обработка не началась, оно возвращается в очередь.

---

## 7. База данных

Подключение — [`src/shared/db.ts`](../src/shared/db.ts): `MikroORM.init` с единым конфигом [`src/mikro-orm.config.ts`](../src/mikro-orm.config.ts). Именование колонок —
snake_case (`UnderscoreNamingStrategy`).

Схема (миграция [`migrations/Migration20240101000000.ts`](../migrations/Migration20240101000000.ts)):

```mermaid
erDiagram
    template {
        string key PK
        text body
        boolean active
        datetime created_at
        datetime updated_at
    }
    template_parameter {
        string id PK
        string name
        string template_key
        datetime created_at
    }
    sms {
        string id PK
        string phone
        text content
        string status
        int smscount
        string message_id
        datetime date_send
        text error
        datetime created_at
        datetime updated_at
    }
    template ||--o{ template_parameter : "template_key"
```

Статусы SMS: `pending`, `sent`, `failed`, `queued`.

---

## 8. Логирование

[`src/shared/logger.ts`](../src/shared/logger.ts) — winston: консоль + файлы `logs/error.log` и `logs/combined.log` (каталог создаётся при старте). Все модули
используют единый `logger`; `console.*` в коде не используется.

---

## 9. Graceful shutdown

При `SIGTERM`/`SIGINT`/`uncaughtException` ([`src/server.ts`](../src/server.ts)):

1. `server.close()` — прекратить приём новых соединений.
2. `processor.stop()` — дождаться текущей итерации воркера.
3. `closeSmppClient()` — закрыть SMPP-сессию.
4. `queue.close()` — закрыть Redis.
5. `closeDb()` — закрыть подключение к PostgreSQL.
6. `process.exit(0)`; на случай зависания — принудительный выход по таймауту 10 с.

`unhandledRejection` логируется без остановки; `uncaughtException` — логируется и инициирует остановку.

---

## 10. Конфигурация

[`src/config.ts`](../src/config.ts) читает переменные окружения с тестовыми дефолтами: БД, Redis, порт, SMPP (login/password/alpha/host/port), окно отправки.
Полный список — в [`.env.example`](../.env.example) и [README](../README.md).

---

## 11. Сводка алгоритма по шагам

1. Процесс стартует: подключается к PostgreSQL, создаёт Redis-клиент, запускает воркер очереди и HTTP-сервер.
2. Входящий запрос проходит helmet → CORS → логирование → лимитеры → валидацию.
3. `direct`/`template` — синхронная отправка через SMPP; `queue` — постановка в Redis.
4. Воркер последовательно разбирает очередь: ждёт окно отправки, отправляет через SMPP, сохраняет результат; при ошибке повторяет (до 3 попыток), затем DLQ.
5. При остановке процесс корректно завершает HTTP, воркер, SMPP, Redis и БД.
