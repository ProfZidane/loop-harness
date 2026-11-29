#!/usr/bin/env node
// Checks schema.prisma files against the PostgreSQL pack. Usage: check-prisma.js <schema.prisma>...
// A justified exception: "/// loop:allow <rule> <reason>" on the line above the model or field.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { report } from './args.js';

const MODEL = /^model\s+(\w+)\s*\{$/;
const FIELD = /^(\w+)\s+([\w[\]?]+)(.*)$/;
const ALLOW = /^\/\/\/\s*loop:allow\s+([\w-]+)/;

const parseModels = (text) =>
  text.split('\n').map((line) => line.trim()).reduce(
    (state, line) => {
      const allow = ALLOW.exec(line);
      if (allow) return { ...state, pending: [...state.pending, allow[1]] };
      const model = MODEL.exec(line);
      if (model) return { ...state, pending: [], current: { name: model[1], allow: state.pending, fields: [], blocks: [] } };
      if (!state.current) return { ...state, pending: [] };
      if (line === '}') return { models: [...state.models, state.current], current: null, pending: [] };
      const field = FIELD.exec(line);
      const current = line.startsWith('@@')
        ? { ...state.current, blocks: [...state.current.blocks, line] }
        : field ? { ...state.current, fields: [...state.current.fields, { name: field[1], type: field[2], attrs: field[3], allow: state.pending }] } : state.current;
      return { ...state, current, pending: [] };
    },
    { models: [], current: null, pending: [] },
  ).models;

const has = (model, name, pattern) => model.fields.some((f) => f.name === name && pattern.test(`${f.type}${f.attrs}`));

const MODEL_RULES = {
  'internal-id': (m) => has(m, 'id', /^BigInt.*@id.*@default\(autoincrement\(\)\)/) || 'id must be BigInt @id @default(autoincrement())',
  'public-id': (m) => has(m, 'publicId', /^String.*@unique.*@default\(uuid\(7\)\).*@db\.Uuid/) || 'publicId must be String @unique @default(uuid(7)) @db.Uuid',
  'created-at': (m) => has(m, 'createdAt', /^DateTime.*@default\(now\(\)\)/) || 'createdAt DateTime @default(now()) is missing',
  'updated-at': (m) => has(m, 'updatedAt', /^DateTime.*@updatedAt/) || 'updatedAt DateTime @updatedAt is missing',
  'soft-delete': (m) => has(m, 'deletedAt', /^DateTime\?/) || 'deletedAt DateTime? is missing (soft delete)',
};

const relationFields = (field) => /@relation\([^)]*fields:\s*\[([^\]]+)\]/.exec(field.attrs)?.[1].split(',').map((s) => s.trim()) ?? [];

const indexed = (model, column) =>
  model.blocks.some((block) => new RegExp(`^@@(index|unique|id)\\(\\[\\s*${column}\\b`).test(block))
  || model.fields.some((f) => f.name === column && /@unique|@id/.test(f.attrs));

const fieldProblems = (model) => model.fields.flatMap((field) => [
  ...(field.type.startsWith('DateTime') && !/@db\.Timestamptz/.test(field.attrs) && !field.allow.includes('timestamptz')
    ? [`${model.name}.${field.name}: DateTime must be @db.Timestamptz`] : []),
  ...(relationFields(field).length > 0 && !/onDelete:/.test(field.attrs) && !field.allow.includes('on-delete')
    ? [`${model.name}.${field.name}: relation needs an explicit onDelete`] : []),
  ...relationFields(field).filter((column) => !indexed(model, column) && !field.allow.includes('fk-index'))
    .map((column) => `${model.name}.${column}: foreign key column needs @@index([${column}])`),
]);

export const checkSchema = (text, file = 'schema.prisma') =>
  parseModels(text).flatMap((model) => [
    ...Object.entries(MODEL_RULES)
      .filter(([rule]) => !model.allow.includes(rule))
      .map(([, check]) => check(model))
      .filter((result) => result !== true)
      .map((message) => `${model.name}: ${message}`),
    ...fieldProblems(model),
  ]).map((problem) => `${file}: ${problem}`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = process.argv.slice(2).flatMap((file) => checkSchema(readFileSync(file, 'utf8'), file));
  process.exitCode = report('Prisma schema', problems);
}
