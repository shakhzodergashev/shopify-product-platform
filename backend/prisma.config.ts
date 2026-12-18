// Prisma CLI settings (used by `prisma migrate`, `prisma generate`, `prisma studio`).
// `dotenv/config` loads backend/.env so DATABASE_URL is available here.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
