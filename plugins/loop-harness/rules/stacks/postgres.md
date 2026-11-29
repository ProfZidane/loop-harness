# Stack pack: PostgreSQL + Prisma

Default database (rules/core.md, section 1). Access through Prisma from TypeScript. Schema checks: `loop-check-prisma` (`scripts/gates/src/check-prisma.js`), run in CI on every `schema.prisma`.

## Mapping of core principles

| Core principle | PostgreSQL rule | Enforcement |
|---|---|---|
| Errors are values | Prisma errors converted once (`toDbError`) into error values in repositories; known codes (unique violation, foreign key violation) become business errors | [REVIEW] |
| SRP, layers | Prisma client used only in `repositories/` and `config/database.ts` | [LINT] (`import-x/no-restricted-paths`, see express pack) |
| Naming | camelCase everywhere, Prisma default: models PascalCase singular, fields camelCase, no `@map` | [REVIEW] |
| No magic numbers | page sizes and limits are named constants | [LINT] |

## Schema

| Rule | Example | Enforcement |
|---|---|---|
| Internal id: `id BigInt @id @default(autoincrement())`, never exposed by the API | | [CI] |
| Public id: `publicId String @unique @default(uuid(7)) @db.Uuid`, the only id in URLs and responses | `/sales/0192f1c4-...` | [CI] |
| `createdAt DateTime @default(now()) @db.Timestamptz` and `updatedAt DateTime @updatedAt @db.Timestamptz` on every model | | [CI] |
| Every `DateTime` is `@db.Timestamptz` | | [CI] |
| Soft delete: `deletedAt DateTime? @db.Timestamptz` on every model; reads always filter `deletedAt: null`; a planned purge handles legal deletion | | [CI] + [REVIEW] |
| Every relation has its foreign key with an explicit `onDelete` | `@relation(fields: [marketId], references: [id], onDelete: Restrict)` | [CI] |
| Every foreign key column is indexed (`@@index`), and every filtered or sorted column | `@@index([marketId])` | [CI] for FKs, [REVIEW] for the rest |
| Money: `Decimal @db.Decimal(12, 2)`, plus a currency column when the product is multi-currency; conversion only in `utils/money.ts` | | [REVIEW] |
| Closed lists: Prisma `enum` | `enum SaleStatus { open closed }` | [REVIEW] |

A justified exception is written on the line above the field or model: `/// loop:allow <rule> <reason>` (for example a join table without `publicId`). The reviewer judges the reason.

## Migrations

1. Change `schema.prisma`.
2. `npx prisma migrate dev --name <snake_case_description>` generates `prisma/migrations/<timestamp>_<name>/migration.sql`.
3. Read the generated SQL; the code reviewer reads it too.
4. Commit schema and migration together.

- An applied migration is never edited. Forward only; no down migration in production.
- Breaking change = expand and contract, in two tickets: add the new column and write both; then migrate data and drop the old one. [REVIEW]
- Production applies migrations with `prisma migrate deploy` only.
- Any change under `prisma/` is sensitive. [PR]

## Repositories

- Repositories own their transactions: an operation that writes several tables is one repository function wrapping `prisma.$transaction`. [REVIEW]
- Every query is scoped by the owner (`marketId`, `orgId`) taken from the authenticated identity, never from the request body. [REVIEW security]
- Explicit `select` on list reads: only the columns the caller uses. [REVIEW]
- Long lists use cursor pagination (`cursor` + `take` on a unique, ordered column); offset only for small bounded lists. [REVIEW]
- Raw SQL only through the tagged `prisma.$queryRaw` and `prisma.$executeRaw`; `$queryRawUnsafe` and `$executeRawUnsafe` are forbidden. [LINT]

## Tests

| Layer | Database |
|---|---|
| Repository (queries, constraints, transactions) | dedicated test database (`DATABASE_URL_TEST`), migrations applied, data reset per test |
| API (supertest) | same test database, end to end |
| Service (business logic, every `Result` branch) | repositories mocked with `vi.mock`, no database |

A mock cannot check a constraint, a foreign key or a transaction: repository behaviour is always tested on the real database.

## Scaffold

| File | Content |
|---|---|
| `prisma/schema.prisma` | `datasource db { provider = "postgresql" }`, generator, no model yet beyond what the scaffold needs |
| `src/config/database.ts` | the single `PrismaClient` instance, no query at import time |
| `src/repositories/db-error.ts` | `toDbError`: Prisma error to error value |
| `test/setup/database.ts` | applies migrations to `DATABASE_URL_TEST` and resets data between tests |
| `docker-compose.yml` | local PostgreSQL for development and tests |
| `.env.example` | `DATABASE_URL`, `DATABASE_URL_TEST`, no secret value |
| `package.json` scripts | `db:migrate` (`prisma migrate dev`), `db:deploy` (`prisma migrate deploy`), `postinstall` (`prisma generate`) |

Dependencies: `@prisma/client`; dev: `prisma`. Current major versions only.
