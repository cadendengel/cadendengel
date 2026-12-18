# Revision history

## 2026-12-18 · FAC-472 · round 1
**Found:** the Worker did not start in the Workers runtime (wrangler dev: "Incorrect type for map entry 'INCREMENT_SQL'"), so it answered no request although the node tests and the dry run passed.
**Root cause:** src/index.mjs exported the SQL strings READ_SQL and INCREMENT_SQL; workerd treats every named export of the main module as an entrypoint and rejects non-function values, and neither node:test nor the dry run executes the module in workerd.
**Fix:** moved the two SQL constants to src/sql.mjs, imported by src/index.mjs and by the tests, so the main module exports only parseCounterRoute and the default handler; wrangler dev --local now starts and answers 0, 1, 2, 404, 400, 405 with the CORS and no-store headers.

## 2026-12-18 · FAC-472 · round 0
**Found:** the card-472 branch was identical to origin/dev: no infrastructure/counter-worker/ files and no CI step had been committed, so no criterion could be checked.
**Root cause:** the build's work was left uncommitted outside this worktree's branch, so the handoff saw only dev's head.
**Fix:** the Worker, schema, wrangler.toml, package.json, tests, README and the ci.yml step are committed on card-472 (58a6f6e..37526ea); 31 node tests, the wrangler dry run and the client lint, build and tests pass.

## 2026-12-17 · FAC-254 · round 1
**Found:** check-site.sh failed a 403, 404 or 501 on the first request instead of retrying it (a 403 then 200 ended in FAIL), contrary to AC-5 and the README.
**Root cause:** curl's --retry-all-errors only retries what curl counts as an error; without --fail an HTTP 4xx/5xx is a success to curl, so only its built-in transient codes were retried.
**Fix:** added --fail to the curl call and capture its exit code instead of overwriting the status, so the FAIL line still names the last status (or says there was no HTTP answer).

## 2026-12-16 · FAC-199 · round 1
**Found:** with site storage blocked and the system set to dark, /404.html rendered light (AC-4).
**Root cause:** the pre-paint script read localStorage and fell back to prefers-color-scheme inside one try, so a throwing storage read skipped the system fallback too.
**Fix:** read localStorage in its own try, then apply the saved theme or the system preference.

## 2026-12-16 · FAC-82 · round 0
**Found:** 'View My Work' landed the Projects heading 68 px below the sticky header (AC-1 allows about 24 px) at 1280 and 390 px.
**Root cause:** The scroll targeted the #projects section, whose 2.5rem top padding plus the h3's default 1em top margin (28 px) sit above the heading; the spec assumed only 1rem.
**Fix:** handleViewWorkClick now scrolls to '#projects h3' (falling back to #projects), so the heading lands flush under the header; smoothScrollTo is unchanged.
