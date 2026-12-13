# Lakoh Sport API (Express + Prisma, run with tsx).
# On start it applies any new database migrations, then starts the server on port 5000.
# Settings come from lakoh-sport-backend/.env on the server (env_file in docker-compose.yml).
# Customer uploads live in a Docker volume mounted at /app/uploads.

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV TZ=Asia/Kuala_Lumpur

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# generate does not connect to the database; the URL only has to be present.
RUN DATABASE_URL="mysql://build:build@localhost:3306/build" npx prisma generate --config prisma7.config.ts

ENV NODE_ENV=production
EXPOSE 5000
CMD ["sh", "-c", "npx prisma migrate deploy --config prisma7.config.ts && exec npm start"]
