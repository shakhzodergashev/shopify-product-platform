# Backend image: NestJS + Prisma.
FROM node:24-slim

# Prisma's migration engine needs OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 1. Install packages first. Docker caches this step, so it only runs again
#    when package.json or the Prisma schema changes, not on every code change.
#    `npm ci` also runs our postinstall script: `prisma generate`.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

# 2. Copy the code and compile TypeScript to dist/.
COPY . .
RUN npm run build

EXPOSE 3000

# 3. On start: create/update the tables, then start the server.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
