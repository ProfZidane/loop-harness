# Stack rules: Node.js + Express + TypeScript

## Structure (by layer)

```
src/
├── routes/          route definitions + middlewares
├── controllers/     HTTP only (req → service → res)
├── services/        business logic, returns Result
├── repositories/    the ONLY place that talks to the database driver/ODM
├── models/          database schemas (source of truth for entity types)
├── validators/      Zod schemas for input payloads
├── middlewares/     auth, validate, error, rate-limit
├── errors/          error factories (notFound, forbidden, conflict…)
├── utils/
├── config/
└── app.ts
```

- Flow: route → `validate(zod)` → controller → service → repository → ODM. [LINT `import/no-restricted-paths`: controllers cannot import repositories/models; services cannot import the ODM]
- Controller: no try/catch, no business logic; turns the `Result` into HTTP through one shared helper. [REVIEW]
- Validation: Zod middleware on the route; input types via `z.infer`. Default Zod mode (strips unknown keys), not `.strict()` everywhere; handlers read only the parsed output. [REVIEW]

## Response format

- Real HTTP status codes.
- Success: `{ success: true, message, data, meta? }` (`meta` for pagination).
- Error: `{ success: false, message, error: { code: "SCREAMING_SNAKE", details? } }`.
- Unexpected errors → generic 500 + log, never a stack trace in the response. [CI integration test on format]

## Security

- `helmet`, explicit CORS allowlist, rate limit on login / register / forgot-password. [REVIEW + test]
- Auth token depends on the deployment (`.loop/config.yml` → `security.authTransport`):
  - front and API under one registrable domain (`app.x.com` + `api.x.com`) → httpOnly + SameSite cookie, short access token + refresh token
  - different domains → Bearer, short access token, strict CSP
- Access control on routes that need it, checked by the security reviewer. [REVIEW]

## Tests

- Service unit tests with repositories mocked (Vitest).
- API integration tests: supertest + in-memory database, one per route: status, envelope, access control.

## Scaffold

Structure from the section above, plus the minimum that runs, is tested and is secure from the first commit:

| File | Content |
|---|---|
| `src/server.ts` | reads config, starts the app; the only file with side effects at import time |
| `src/app.ts` | builds the Express app: `helmet`, CORS allowlist from config, JSON body limit, routes, error middleware last |
| `src/config/env.ts` | environment parsed with Zod at startup; the app refuses to start on invalid config |
| `src/routes/health.routes.ts` | `GET /health`, public, returns the success envelope |
| `src/controllers/health.controller.ts` | HTTP only |
| `src/middlewares/validate.middleware.ts` | Zod validation, replaces `req.body`/`req.query` with the parsed output |
| `src/middlewares/error.middleware.ts` | maps error values to the error envelope, generic 500 without stack trace |
| `src/errors/app-error.ts` | error factories (`notFound`, `forbidden`, `conflict`, `validation`) as plain objects |
| `src/utils/http-response.ts` | the one helper that turns a `Result` into the HTTP envelope |
| `src/routes/health.routes.test.ts` | supertest: status 200 and envelope shape |
| `.env.example` | every variable, no secret value |

Dependencies: `express`, `helmet`, `cors`, `zod`, `neverthrow`; dev: `supertest`, `vitest`, types.
