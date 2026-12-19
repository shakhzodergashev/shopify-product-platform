# Backend (NestJS + Prisma)

See the [main README](../README.md) for setup, architecture and the API.

```bash
cp .env.example .env        # then set your PostgreSQL password
npm install                 # also runs `prisma generate`
npx prisma migrate deploy   # create the tables
npm run start:dev           # http://localhost:3000

npm test                    # unit tests
npm run test:e2e            # integration tests (uses the database in .env)
```
