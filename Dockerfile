# ---------- Этап сборки ----------
# Node 22+ требуется для require(esm) (MikroORM v7 — ESM-only).
FROM node:22-alpine AS builder

WORKDIR /app

# Зависимости (кэшируемый слой)
COPY package*.json ./
RUN npm ci

# Исходники и конфиги сборки
COPY tsconfig.json tsconfig.prod.json ./
COPY src/ ./src/
COPY migrations/ ./migrations/

# Компиляция TypeScript
RUN npm run build

# ---------- Этап продакшена ----------
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Только production-зависимости
COPY package*.json ./
RUN npm ci --omit=dev

# Скомпилированный код и миграции
COPY --from=builder /app/dist ./dist

# Пользователь без прав root
RUN addgroup -S app && adduser -S app -G app
USER app

EXPOSE 1344

# Применяем миграции и запускаем сервер
CMD ["sh", "-c", "npx mikro-orm --config ./dist/src/mikro-orm.config.js migration:up && node dist/src/server.js"]
