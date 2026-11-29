# Language pack: TypeScript

Applies to every TypeScript stack (Express, Angular, Ionic, others). Lint preset: `presets/eslint`, copied into `.loop/eslint/` by loop-init. Nothing is published to npm.

## Mapping of core principles

| Core principle | TypeScript rule | Enforcement |
|---|---|---|
| Functional first | no `class`, no `this` outside framework classes (Angular decorated classes, Mongoose models) | [LINT] |
| Errors are values | `neverthrow` (`Result`, `ResultAsync`) for business logic | [REVIEW] |
| Immutability | `const`, `readonly`, spread; no `let`, no mutation | [LINT] |
| Function at most 30 lines | `max-lines-per-function` | [LINT] |
| Dictionary over branching | `Record<Union, Value or Fn>`, exhaustive by type; no `switch` over 2 cases | [LINT + REVIEW] |
| No magic numbers | `@typescript-eslint/no-magic-numbers`, ignore 0, 1, -1 | [LINT] |
| No emoji | `loop/no-emoji`, literal and escaped | [LINT] |
| TODO with issue | `loop/todo-requires-issue` | [LINT] |

## Dictionary example

```ts
const computeByType: Record<ExpenseType, (e: Expense) => Decimal> = {
  rent: computeRent,
  taxes: computeTaxes,
  electricityBill: computeBill,
};
export const compute = (e: Expense): Decimal => computeByType[e.type](e);
```

## Naming and types

- camelCase everywhere (database, API, code): zero mapping. [LINT]
- Files `kebab-case.<type>.ts` (`expense.service.ts`); constants `SCREAMING_SNAKE`; types `PascalCase`. [LINT]
- No `any`: `unknown` + narrowing. [LINT]
- Explicit return type on every exported function. [LINT]
- `tsc --noEmit` strict, zero error. [CI]

## Modules and tests

- Dependencies through direct ES imports; mock with `vi.mock`.
- Test runner: Vitest. Dead code: knip. Format: Prettier.

## Scaffold

Used by the builder when a new project starts. Every app or package gets:

| File | Content |
|---|---|
| `package.json` | `"type": "module"`, scripts `lint`, `typecheck`, `test`, `test:coverage`, `dead-code`, `build` |
| `tsconfig.json` | `strict: true`, `noUncheckedIndexedAccess: true`, target ES2022, module and resolution matching the stack |
| `eslint.config.js` | imports the preset of the stack from the root `.loop/eslint/src/<preset>.js` |
| `vitest.config.ts` | coverage provider v8, reporters `text` and `cobertura` |
| `.prettierrc` | `{ "singleQuote": true, "printWidth": 120 }` |
| `.gitignore` | `node_modules`, `dist`, `coverage`, `.env*` except `.env.example` |

Monorepo (`apps/web`, `apps/api`): root `package.json` with `"workspaces": ["apps/*"]` and root scripts that run each script in every workspace (`npm run lint --workspaces --if-present`). Each app keeps its own `eslint.config.js`, so layer boundaries resolve from the app root.

Install current major versions; never pin from memory.
