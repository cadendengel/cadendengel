# Project knowledge

Durable facts about this codebase: build and test quirks, environment, conventions. Kept by the factory: entries are approved by a person in the Inbox.

## To see the About section's 'Portfolio Snapshot' fallback card, run 'npm run build && np...

To see the About section's 'Portfolio Snapshot' fallback card, run 'npm run build && npm run preview': preview has no /api/counter proxy (only the dev server proxies it to counterapi.dev in vite.config.js), so the counter request always fails there and the fallback shows.

*2026-12-17, from FAC-80, approved in the Inbox.*

## The repo and the factory machine have no image tool (no ImageMagick, ffmpeg or Python P...

The repo and the factory machine have no image tool (no ImageMagick, ffmpeg or Python PIL; `convert` is the Windows system32 one). Use `npx --yes sharp-cli` to make images and `file <img>` (Git Bash) to read their size.

*2026-12-17, from FAC-84, approved in the Inbox.*

## The CloudFront distribution (EEFOQLPBESWP) isn't defined in the repo: infrastructure/ h...

The CloudFront distribution (EEFOQLPBESWP) isn't defined in the repo: infrastructure/ holds only the counter-proxy SAM stack, and the GitHub deploy role can only create invalidations, so any change to the distribution's settings needs a runbook and a person step.

*2026-12-17, from FAC-83, approved in the Inbox.*

## The SAM CLI is not installed on the factory machine; check infrastructure/counter-proxy...

The SAM CLI is not installed on the factory machine; check infrastructure/counter-proxy/template.yaml with `python -m pip install cfn-lint && python -m cfnlint <template>`. CI only runs `node --check` on index.mjs and never validates the template.

*2026-12-17, from FAC-88, approved in the Inbox.*

## client/src/index.css is imported in main.jsx before App.jsx imports App.css, so App.css...

client/src/index.css is imported in main.jsx before App.jsx imports App.css, so App.css rules win over the same selectors in index.css in both dev and the built bundle.

*2026-12-17, from FAC-87, approved in the Inbox.*

## The Playwright MCP here may only write screenshots under the checkout (.playwright-mcp)...

The Playwright MCP here may only write screenshots under the checkout (.playwright-mcp); save there, move the files to the run folder, then delete .playwright-mcp so the checkout stays clean.

*2026-12-17, from FAC-71, approved in the Inbox.*

## vite preview reuses server.proxy, so /api/counter on a local preview hits the real api....

vite preview reuses server.proxy, so /api/counter on a local preview hits the real api.counterapi.dev and increments the live counter; in browser tests, mock '**/api/counter/**' with context.route (200 {count:N} for numbers, 500 for the Portfolio Snapshot fallback).

*2026-12-17, from FAC-73, approved in the Inbox.*

## cfn-lint 1.x has no __main__, so `python -m cfnlint` fails; use `cfn-lint <template>`....

cfn-lint 1.x has no __main__, so `python -m cfnlint` fails; use `cfn-lint <template>`. It also does not run the SAM transform: misspelled keys inside AWS::Serverless::HttpApi DefaultRouteSettings pass, so lint the aws-sam-translator output too.

*2026-12-17, from FAC-72, approved in the Inbox.*

## The Playwright MCP writes a self-ignored .playwright-mcp/ folder into the QA checkout r...

The Playwright MCP writes a self-ignored .playwright-mcp/ folder into the QA checkout root (it has its own .gitignore, so git status stays clean); move its logs to the run folder and delete it before finishing.

*2026-12-17, from FAC-70, approved in the Inbox.*

## To get the literal scrollWidth == viewport width that the AC asks for at phone widths,...

To get the literal scrollWidth == viewport width that the AC asks for at phone widths, measure with mobile emulation (Playwright isMobile:true, which uses overlay scrollbars); a desktop viewport subtracts the 15 px scrollbar (e.g. 345 at 360). For a baseline build of main, use git archive <sha> client into the run folder, not a worktree in the QA checkout.

*2026-12-17, from FAC-75, approved in the Inbox.*

## client/eslint.config.js lints every .js file under client/ including client/public/, wi...

client/eslint.config.js lints every .js file under client/ including client/public/, with js.configs.recommended, so a public script needs a comment inside an empty catch {} (no-empty).

*2026-12-17, from FAC-83, approved in the Inbox.*

## Any card that touches the Google Fonts link will hit the QA host guard (fonts.googleapi...

Any card that touches the Google Fonts link will hit the QA host guard (fonts.googleapis.com is not allowed): stub css2 with Playwright route interception, serve Google's Inter TTF from the google/fonts GitHub repo, and expect the live-response check to end BLOCKED real-third-party unless the host is added to qa-hosts.json.

*2026-12-17, from FAC-85, approved in the Inbox.*

## cfn-lint 1.x cannot run as `python -m cfnlint` (no __main__); use the `cfn-lint` CLI. T...

cfn-lint 1.x cannot run as `python -m cfnlint` (no __main__); use the `cfn-lint` CLI. To check SAM-generated resources offline, pip install aws-sam-translator into a --target dir outside the repo, set AWS_DEFAULT_REGION, and replace CodeUri with an {Bucket,Key} placeholder before calling samtranslator transform(). The autoqa host guard rejects any URL-like string in a shell command, even a parameter value, so keep URLs out of commands.

*2026-12-17, from FAC-88, approved in the Inbox.*

## infrastructure/counter-proxy/package.json has no runtime dependencies on purpose (FAC-8...

infrastructure/counter-proxy/package.json has no runtime dependencies on purpose (FAC-88): the nodejs22.x Lambda runtime provides @aws-sdk; anything needed only for tests goes in devDependencies, which sam build omits.

*2026-12-17, from FAC-197, approved in the Inbox.*

## In cadendengel QA the Playwright MCP may only write inside the checkout, under .playwri...

In cadendengel QA the Playwright MCP may only write inside the checkout, under .playwright-mcp/, which is gitignored; a screenshot saved without that prefix lands untracked in the repo root. Save screenshots as .playwright-mcp/<name>.png and move them to the run folder, and the host guard blocks github.com, so render Markdown with 'gh api markdown' and serve it locally.

*2026-12-17, from FAC-89, approved in the Inbox.*

## Cards are built on origin/dev, which is ahead of main (FAC-70..88 are on dev only as of...

Cards are built on origin/dev, which is ahead of main (FAC-70..88 are on dev only as of 2026-12-16); acceptance checks written as `git diff main` must use `git diff origin/dev` or they list unrelated dev commits.

*2026-12-17, from FAC-197, approved in the Inbox.*

## deploy.yml changes cannot be run from the factory; @action-validator/cli (npx, run from...

deploy.yml changes cannot be run from the factory; @action-validator/cli (npx, run from the QA run folder) validates the workflow schema offline and rejects a bad key, which is a useful positive-controlled check alongside js-yaml.

*2026-12-17, from FAC-194, approved in the Inbox.*

## SAM isn't installed on the QA host, but `pip install aws-sam-cli` into a venv in the ru...

SAM isn't installed on the QA host, but `pip install aws-sam-cli` into a venv in the run folder and running `sam build -t infrastructure/counter-proxy/template.yaml --build-dir <run folder>` from a git-archive copy shows exactly what the Lambda bundle ships, with no AWS access. In Git Bash, prefix `git show origin/dev:<path>` with MSYS_NO_PATHCONV=1 or the path gets mangled.

*2026-12-17, from FAC-197, approved in the Inbox.*

## The local main branch in the qa worktrees is stale (cab76da), so `git diff main --stat`...

The local main branch in the qa worktrees is stale (cab76da), so `git diff main --stat` lists template.yaml and IAM files changed by earlier merged cards; diff against the card's merge-base with origin/dev or use `git log main..HEAD` to see what the card itself changed.

*2026-12-17, from FAC-197, approved in the Inbox.*

## cadendengel: PRs merge into dev and main is far behind it, so check that App.jsx is unt...

cadendengel: PRs merge into dev and main is far behind it, so check that App.jsx is untouched with 'git log <merge-base with origin/dev>..HEAD -- client/src/App.jsx', not 'git diff main'. To test the page with the counter failing without calling the real counterapi.dev, block **/api/counter/** in Playwright with page.context().route.

*2026-12-17, from FAC-198, approved in the Inbox.*

## In QA checkouts of cadendengel the local main ref is stale (cab76da) and branches are c...

In QA checkouts of cadendengel the local main ref is stale (cab76da) and branches are cut from origin/dev; use origin/dev or the merge-base, not main, for 'git diff main' must-not checks.

*2026-12-17, from FAC-198, approved in the Inbox.*

## Local `main` in QA checkouts lags `origin/dev` (card branches are cut from dev), so `gi...

Local `main` in QA checkouts lags `origin/dev` (card branches are cut from dev), so `git diff main --stat` lists unrelated files such as infrastructure/counter-proxy/package*.json from FAC-197; judge 'no package change' criteria on the card's own commit (git diff <sha>~1 <sha>) and the client/ package files.

*2026-12-17, from FAC-202, approved in the Inbox.*

## Line numbers quoted on cards for client/src/index.css and App.css can be a few lines of...

Line numbers quoted on cards for client/src/index.css and App.css can be a few lines off; match on selectors, not line numbers. The 'one definition each' grep for '.project-card {' also counts the legitimate rule inside the max-width: 800px media query.

*2026-12-17, from FAC-204, approved in the Inbox.*

## Factory PRs in cadendengel target dev, and origin/main stays at the onboarding commit u...

Factory PRs in cadendengel target dev, and origin/main stays at the onboarding commit until a release, so any criterion's 'git diff origin/main' lists dev's already-merged work; judge scope with 'git diff origin/dev...HEAD' and say so.

*2026-12-17, from FAC-196, approved in the Inbox.*

## In cadendengel, vite preview reuses server.proxy, so /api/counter in both dev and previ...

In cadendengel, vite preview reuses server.proxy, so /api/counter in both dev and preview reaches the live counterapi.dev; intercept the route in Playwright (abort, 500 or a fulfilled {value:n}) to test the counter without counting. Dev mode also sends two extra non-counting reads because of React StrictMode; only the production build sends exactly two requests.

*2026-12-17, from FAC-203, approved in the Inbox.*

## Under `vite preview`, /api/counter returns 410, so the About card always shows the Port...

Under `vite preview`, /api/counter returns 410, so the About card always shows the Portfolio Snapshot fallback. To see the 'Website Traffic' view, fake the counter in the browser (Playwright page.route returning {value:N}); never call the deployed Lambda. The Playwright MCP can only save screenshots inside the checkout's gitignored .playwright-mcp/ folder, so move them out and delete that folder before finishing.

*2026-12-17, from FAC-80, approved in the Inbox.*

## To test the visit counter, route '**/api/counter/**' in Playwright (abort or fulfill) i...

To test the visit counter, route '**/api/counter/**' in Playwright (abort or fulfill) in a fresh browser.newContext() per scenario. Under `npm run dev`, StrictMode runs the trackVisit effect twice, so you see 4 counter requests (an /up pair, then a read pair); `npm run preview` sends 2. Check guard state on both.

*2026-12-17, from FAC-81, approved in the Inbox.*

## The page loads Inter from fonts.googleapis.com, so blocking outside hosts in Playwright...

The page loads Inter from fonts.googleapis.com, so blocking outside hosts in Playwright changes the header height (78 vs 77 px at 1280, 99 vs 97 px at phone widths). Allow the Google Fonts hosts and block only the rest when measuring layout. Locally, the visit counter (/api/counter) returns 410 under vite preview.

*2026-12-17, from FAC-82, approved in the Inbox.*

## The deploy workflow's S3 commands can be tested without AWS: pip install awscli and mot...

The deploy workflow's S3 commands can be tested without AWS: pip install awscli and moto[server] into a venv in the run folder, start moto_server on a FACTORY_PORT port, and run the step commands from client/ with the aws command pointed at the local server through --endpoint-url and dummy AWS_* env vars. Playwright MCP can only save screenshots inside the checkout, so move them (and .playwright-mcp/) to the run folder afterwards to keep the checkout clean.

*2026-12-17, from FAC-195, approved in the Inbox.*

## In factory worktrees origin/main can lag behind the card's base (cards stack on origin/...

In factory worktrees origin/main can lag behind the card's base (cards stack on origin/dev), so diff-stat checks written against origin/main list earlier cards' files; compare against HEAD~1 or origin/dev to see the card's own change.

*2026-12-17, from FAC-196, approved in the Inbox.*

## In local dev the traffic card always shows the neutral fallback, because the vite /api/...

In local dev the traffic card always shows the neutral fallback, because the vite /api/counter proxy goes to api.counterapi.dev, which answers 410. Any check of the accent-coloured .traffic-value needs the counter mocked in the browser (Playwright page.route returning {"value": 1234}), which also avoids calling the real counter.

*2026-12-17, from FAC-74, approved in the Inbox.*

## In client/, `vite preview` reuses server.proxy, so /api/counter is forwarded to the thi...

In client/, `vite preview` reuses server.proxy, so /api/counter is forwarded to the third-party counter service, which answers 410 Gone; every local load logs 2-4 console errors, so compare against an origin/dev build before calling them a regression. dev also has `npm test` (vitest, 8 tests) and CI runs it, although FACTORY.md says there are no unit tests.

*2026-12-17, from FAC-90, approved in the Inbox.*

## In cadendengel, check-site.sh needs curl --fail so that --retry-all-errors retries 4xx...

In cadendengel, check-site.sh needs curl --fail so that --retry-all-errors retries 4xx answers; with --fail, --write-out '%{http_code}' still prints the final code. Test retries against a local stub that answers a fixed sequence of codes, because QA cannot reach the live site.

*2026-12-17, from FAC-254, approved in the Inbox.*
