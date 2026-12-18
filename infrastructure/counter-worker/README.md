# Counter Worker

A Cloudflare Worker that serves the site's two visit counters from a D1 table. It answers the same
API as the Lambda in `infrastructure/counter-proxy/` (API Gateway + DynamoDB) and is meant to replace
it. Nothing routes to it yet: the AWS stack keeps serving until CloudFront is switched over.

It has no runtime dependencies: `src/index.mjs` is the Worker and `src/sql.mjs` holds its two SQL
statements. The main module exports only functions and the default handler, because the Workers
runtime treats every named export as an entrypoint and refuses to start on any other value.

## API

The Worker accepts the full path CloudFront forwards (`/api/counter/...`) and the same path without
the `/api/counter` prefix.

| Request | Answer |
| --- | --- |
| `GET /api/counter/v1/NAMESPACE/NAME/` | `200 {"value": N}`, the stored count, or `0` when there is no row yet. Never writes. |
| `GET /api/counter/v1/NAMESPACE/NAME/up` | Adds one in a single atomic statement and answers `200 {"value": N}` with the new count. |
| `OPTIONS` on any path | `204` with an empty body. |
| Any other method | `405 {"error":"Method not allowed"}` |
| A path that isn't `/v1/NAMESPACE/NAME[/][up]` | `400 {"error":"Invalid counter path"}` |
| A counter not in the list below | `404 {"error":"Unknown counter"}` |
| No `COUNTERS` D1 binding | `500 {"error":"Counter database is not configured"}` |
| A D1 error | `500 {"error":"Counter service unavailable"}` |

Every answer carries `Access-Control-Allow-Origin` (the `ALLOWED_ORIGIN` var, or
`https://cadendengel.com` when it is unset), `Access-Control-Allow-Methods: GET,OPTIONS`,
`Access-Control-Allow-Headers: Content-Type,Accept` and `Vary: Origin`. JSON answers also carry
`Content-Type: application/json; charset=utf-8` and `Cache-Control: no-store`.

## Counters

Only these two counter ids (`NAMESPACE#NAME`) may be read or incremented:

- `cadendengel-portfolio#website-page-loads`
- `cadendengel-portfolio#website-unique-sessions`

They are stored in the D1 table `counters` (`schema.sql`): `id`, `value`, `updated_at`.

## Tests

```sh
cd infrastructure/counter-worker && npm test
```

`node --test` runs `index.test.mjs`: the Worker against a fake D1 binding, plus the schema and the
Worker's SQL on a real SQLite database (`node:sqlite`, Node 22.13 or later). CI runs the same
command on every pull request.

## Deploying

A person deploys the Worker with wrangler from their own machine; the factory and CI never touch
the Cloudflare account. In outline: create the D1 database `cadendengel-counters`, put its id in
`database_id` in `wrangler.toml`, apply `schema.sql` to it, then `npx wrangler deploy`. The
switch-over runbook (moving the current counts and pointing CloudFront's `/api/counter/*` at the
Worker) comes in a later card.
