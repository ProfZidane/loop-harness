import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSchema } from '../src/check-prisma.js';

const good = `
model Market {
  id        BigInt    @id @default(autoincrement())
  publicId  String    @unique @default(uuid(7)) @db.Uuid
  name      String
  sales     Sale[]
  createdAt DateTime  @default(now()) @db.Timestamptz
  updatedAt DateTime  @updatedAt @db.Timestamptz
  deletedAt DateTime? @db.Timestamptz
}

model Sale {
  id        BigInt    @id @default(autoincrement())
  publicId  String    @unique @default(uuid(7)) @db.Uuid
  marketId  BigInt
  market    Market    @relation(fields: [marketId], references: [id], onDelete: Restrict)
  total     Decimal   @db.Decimal(12, 2)
  createdAt DateTime  @default(now()) @db.Timestamptz
  updatedAt DateTime  @updatedAt @db.Timestamptz
  deletedAt DateTime? @db.Timestamptz

  @@index([marketId])
}
`;

test('a schema that follows the pack passes', () => {
  assert.deepEqual(checkSchema(good), []);
});

test('each rule is reported', () => {
  const bad = `
model Sale {
  id        String   @id @default(uuid())
  marketId  BigInt
  market    Market   @relation(fields: [marketId], references: [id])
  soldAt    DateTime
}`;
  const problems = checkSchema(bad, 'apps/api/prisma/schema.prisma').join('\n');
  ['id must be BigInt', 'publicId must be', 'createdAt', 'updatedAt', 'deletedAt', 'soldAt: DateTime must be @db.Timestamptz',
    'market: relation needs an explicit onDelete', 'marketId: foreign key column needs @@index'].forEach((expected) =>
    assert.ok(problems.includes(expected), `missing: ${expected}\n${problems}`));
  assert.ok(problems.startsWith('apps/api/prisma/schema.prisma: Sale:'));
});

test('justified exceptions are honoured', () => {
  const join = `
/// loop:allow public-id join table, never exposed
/// loop:allow soft-delete rows are deleted with their parents
model SaleTag {
  id        BigInt   @id @default(autoincrement())
  saleId    BigInt
  sale      Sale     @relation(fields: [saleId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now()) @db.Timestamptz
  updatedAt DateTime @updatedAt @db.Timestamptz

  @@unique([saleId, id])
}`;
  assert.deepEqual(checkSchema(join), []);
});
