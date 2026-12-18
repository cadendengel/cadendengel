# Counter Worker

A Cloudflare Worker that serves the site's two visit counters from a D1 table. It answers the same
API as the earlier AWS Lambda counter proxy (API Gateway + DynamoDB) and is meant to replace
it. Production's `/api/counter/*` moves to it when a person follows the [Switch-over](#switch-over)
section below; until then the AWS stack keeps serving.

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

## Switch-over

A person follows this runbook, on their own machine, to deploy the Worker, copy the live counts into
D1 and point CloudFront's `/api/counter/*` at it. The factory and CI never touch the Cloudflare or AWS
accounts, and nothing in `.github/workflows/` runs any of it. The site's code does not change: it
keeps calling `/api/counter/...` on its own origin, so there is no CORS and the CSP
`connect-src 'self'` still holds.

Do the steps in order. Run every `wrangler` command from `infrastructure/counter-worker/`. The
distribution `EEFOQLPBESWP` is not in any template, so steps 6 to 8 are done by hand in the
CloudFront console. No CloudFront distribution template exists in this repo, so there is no
template to change.

**Do not delete the AWS stack `cadendengel-counter-proxy` (or its DynamoDB table) until step 8, the
top-up, is done.** The top-up reads its DynamoDB values, and the Rollback section needs its API
Gateway origin.

**Never add `/up` to a read.** A GET on `.../website-page-loads/` only reads. A GET on `.../up`
counts a visit and would push the seed and final values off by one.

1. **Check the Workers Free plan.** In the Cloudflare dashboard, open Workers & Pages, Plans. It
   must say Workers Free, with no paid plan on the account. On Free, requests over the daily limit
   fail instead of being billed. Stop if the account is on a paid plan.

2. **Create the D1 database and commit its id.**

   ```sh
   npx wrangler@4 login
   npx wrangler@4 d1 create cadendengel-counters
   ```

   Copy the `database_id` it prints into `wrangler.toml`, replacing `REPLACE_WITH_D1_DATABASE_ID`.
   Open a one-line pull request that commits that change (a D1 id is an identifier, not a secret).
   You can deploy from your working copy while it is in review.

3. **Apply the schema.**

   ```sh
   npx wrangler@4 d1 execute cadendengel-counters --remote --file schema.sql
   ```

4. **Deploy the Worker.**

   ```sh
   npx wrangler@4 deploy
   ```

   Note the workers.dev host it prints: `cadendengel-counter.YOUR-SUBDOMAIN.workers.dev`. Call it
   WORKER_HOST below. Nothing routes to it yet, so visitors are not affected.

5. **Seed D1 with the live counts.** Do this just before the swap, so the seed is as fresh as
   possible.

   1. Read both live values with a plain GET (no `/up`, so reading does not count):

      ```sh
      curl -s https://cadendengel.com/api/counter/v1/cadendengel-portfolio/website-page-loads/
      curl -s https://cadendengel.com/api/counter/v1/cadendengel-portfolio/website-unique-sessions/
      ```

      Each answers `{"value": N}`. Write both numbers down as the **seed values**: SEED_PAGE_LOADS
      and SEED_SESSIONS.

   2. Insert them into D1, replacing the two placeholders with the numbers:

      ```sh
      npx wrangler@4 d1 execute cadendengel-counters --remote --command "INSERT INTO counters (id, value, updated_at) VALUES ('cadendengel-portfolio#website-page-loads', SEED_PAGE_LOADS, strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at; INSERT INTO counters (id, value, updated_at) VALUES ('cadendengel-portfolio#website-unique-sessions', SEED_SESSIONS, strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;"
      ```

      The SQL has no `$` or backtick, so the double quotes work in Git Bash and in PowerShell.

   3. Read both back on the workers.dev host and check they return the seed values:

      ```sh
      curl -s https://WORKER_HOST/api/counter/v1/cadendengel-portfolio/website-page-loads/
      curl -s https://WORKER_HOST/api/counter/v1/cadendengel-portfolio/website-unique-sessions/
      ```

6. **Swap the origin.** In the CloudFront console, open distribution `EEFOQLPBESWP`.

   1. Origins, Create origin: Origin domain is WORKER_HOST (only the host, no path), Protocol is
      **HTTPS only**. Leave the rest as it is and create it.
   2. Behaviors: select the existing `/api/counter/*` behavior and choose Edit. **Edit it; do not
      delete and recreate it.** Set:
      - Origin and origin groups: the new WORKER_HOST origin.
      - Viewer protocol policy: **Redirect HTTP to HTTPS**.
      - Allowed HTTP methods: **GET, HEAD, OPTIONS**.
      - Cache policy: **Managed-CachingDisabled**.
      - Origin request policy: **Managed-AllViewerExceptHostHeader** (or none). Never one that
        forwards the viewer Host header: workers.dev rejects a Host it does not know, and every
        counter request would fail.
   3. Save changes, then wait until the distribution's Last modified column says **Deployed**.

   The API Gateway origin stays in the distribution (see Rollback).

7. **Wait for the Lambda to go quiet.** Edge locations pick up the change at different times, so the
   Lambda keeps getting some requests after the save. In the Lambda console, open
   `cadendengel-counter-proxy`, Monitor, Invocations. Continue once the distribution is Deployed
   **and** there have been no new invocations for 10 minutes.

8. **Top up D1 with the counts that landed on DynamoDB during the swap.**

   1. Read the final values from the API Gateway, with a plain GET (no `/up`). The base URL is the
      `CounterProxyApiUrl` output of the `cadendengel-counter-proxy` stack (CloudFormation console,
      Outputs tab):

      ```sh
      curl -s CounterProxyApiUrl/api/counter/v1/cadendengel-portfolio/website-page-loads/
      curl -s CounterProxyApiUrl/api/counter/v1/cadendengel-portfolio/website-unique-sessions/
      ```

      These are FINAL_PAGE_LOADS and FINAL_SESSIONS.
   2. Add the difference (final minus seed) to D1. Replace DIFF_PAGE_LOADS with FINAL_PAGE_LOADS
      minus SEED_PAGE_LOADS, and DIFF_SESSIONS with FINAL_SESSIONS minus SEED_SESSIONS (a
      difference of 0 is fine):

      ```sh
      npx wrangler@4 d1 execute cadendengel-counters --remote --command "UPDATE counters SET value = value + DIFF_PAGE_LOADS WHERE id = 'cadendengel-portfolio#website-page-loads'; UPDATE counters SET value = value + DIFF_SESSIONS WHERE id = 'cadendengel-portfolio#website-unique-sessions';"
      ```

   3. Read both on the site. Each must be at least its final value (visitors on the Worker may
      already have added to it):

      ```sh
      curl -s https://cadendengel.com/api/counter/v1/cadendengel-portfolio/website-page-loads/
      curl -s https://cadendengel.com/api/counter/v1/cadendengel-portfolio/website-unique-sessions/
      ```

   Only now may the AWS stack be deleted: see
   [Remove the AWS counter stack](../github-actions/IAM.md#remove-the-aws-counter-stack).

9. **Check.**
   - Load https://cadendengel.com in a browser. The About section shows the **Website Traffic**
     card with numbers, not the Portfolio Snapshot fallback.
   - A GET on the site's page-loads path answers 200 with a JSON value no lower than
     FINAL_PAGE_LOADS and a response header that shows it came from Cloudflare:

     ```sh
     curl -s -D - -o /dev/null https://cadendengel.com/api/counter/v1/cadendengel-portfolio/website-page-loads/
     ```

     Look for `HTTP/2 200` and `server: cloudflare` (`cf-ray` also appears). Use a GET as shown, not
     `curl -I`: the Worker answers HEAD with 405.
   - Note on the card that the check passed and the top-up is done.

## Rollback

Until the AWS stack is deleted (a later card), the Lambda path is still there:

1. In the CloudFront console, edit the existing `/api/counter/*` behavior of `EEFOQLPBESWP` and set
   its origin back to the API Gateway origin (the host of `CounterProxyApiUrl`). Keep the other
   settings as they are, save, and wait for **Deployed**.
2. Counts made on the Worker in the meantime are added to DynamoDB only if you want them. That is
   optional: the Lambda just resumes from its own value. Skip it to lose only that short stretch of
   counts.
3. The API Gateway origin stays in the distribution until the AWS stack is deleted, so rollback is
   a single edit. To switch again later, start again from step 5 with a fresh seed read.

The D1 values stay in place after a rollback. To look at them:
`npx wrangler@4 d1 execute cadendengel-counters --remote --command "SELECT * FROM counters"`.
