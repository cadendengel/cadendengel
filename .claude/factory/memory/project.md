# Project knowledge

Durable facts about this codebase: build and test quirks, environment, conventions. Kept by the factory: entries are approved by a person in the Inbox.

## Locally (`npm run dev` and `npm run preview`) the counterStub() plugin in client/vite.c...

Locally (`npm run dev` and `npm run preview`) the counterStub() plugin in client/vite.config.js answers every /api/counter request with 200 and {"value":0} and makes no network call, so the About card shows 'Website Traffic' with 0 counts, not the 'Portfolio Snapshot' fallback; the production Lambda is never called. To see the fallback, block or fail '**/api/counter/**' (Playwright context.route abort or a 500, or DevTools request blocking); to see other numbers (for example to check the accent-coloured .traffic-value), fulfil the route with {"value":N}. Use a fresh browser.newContext() per scenario. StrictMode runs the trackVisit effect twice, so `npm run dev` sends 4 counter requests (an /up pair, then a read pair) and `npm run preview` sends 2; check guard state on both.

*2026-12-18, merged from FAC-80, FAC-73, FAC-203, FAC-74, FAC-81 by FAC-329.*

## The repo and the factory machine have no image tool (no ImageMagick, ffmpeg or Python P...

The repo and the factory machine have no image tool (no ImageMagick, ffmpeg or Python PIL; `convert` is the Windows system32 one). Use `npx --yes sharp-cli` to make images and `file <img>` (Git Bash) to read their size.

*2026-12-17, from FAC-84, approved in the Inbox.*

## The CloudFront distribution (EEFOQLPBESWP) isn't defined in the repo: infrastructure/ h...

The CloudFront distribution (EEFOQLPBESWP) isn't defined in the repo: infrastructure/ holds only the counter-proxy SAM stack, and the GitHub deploy role can only create invalidations, so any change to the distribution's settings needs a runbook and a person step.

*2026-12-17, from FAC-83, approved in the Inbox.*

## The SAM CLI is not installed on the factory machine; lint infrastructure/counter-proxy/...

The SAM CLI is not installed on the factory machine; lint infrastructure/counter-proxy/template.yaml with `python -m pip install cfn-lint`, then `cfn-lint infrastructure/counter-proxy/template.yaml` (exit 0 and no output means clean). Never run `python -m cfnlint`: cfn-lint 1.x has no __main__ and it fails with 'cfnlint is a package and cannot be directly executed'. cfn-lint does not run the SAM transform, so misspelled keys inside AWS::Serverless::HttpApi DefaultRouteSettings pass; also check the SAM-generated resources offline: pip install aws-sam-translator into a --target dir outside the repo, set AWS_DEFAULT_REGION, and replace CodeUri with a {Bucket,Key} placeholder before calling samtranslator transform(). The autoqa host guard rejects any URL-like string in a shell command, even a parameter value, so keep URLs out of commands. CI runs node --check on index.mjs, the counter proxy's npm test and the www-redirect test, but never lints the template.

*2026-12-18, merged from FAC-88, FAC-72 by FAC-329.*

## client/src/index.css is imported in main.jsx before App.jsx imports App.css, so App.css...

client/src/index.css is imported in main.jsx before App.jsx imports App.css, so App.css rules win over the same selectors in index.css in both dev and the built bundle.

*2026-12-17, from FAC-87, approved in the Inbox.*

## The Playwright MCP here may only write inside the checkout, under .playwright-mcp/, whi...

The Playwright MCP here may only write inside the checkout, under .playwright-mcp/, which is self-ignored (it has its own .gitignore, so git status stays clean); a screenshot saved without that prefix lands untracked in the repo root. Save screenshots as .playwright-mcp/NAME.png, move them and the folder's logs to the run folder, then delete .playwright-mcp/ so the checkout stays clean. The host guard blocks github.com, so render Markdown with 'gh api markdown' and serve it locally.

*2026-12-18, merged from FAC-71, FAC-70, FAC-89, FAC-80, FAC-195 by FAC-329.*

## To get the literal scrollWidth == viewport width that the AC asks for at phone widths,...

To get the literal scrollWidth == viewport width that the AC asks for at phone widths, measure with mobile emulation (Playwright isMobile:true, which uses overlay scrollbars); a desktop viewport subtracts the 15 px scrollbar (e.g. 345 at 360). For a baseline build of main, use git archive <sha> client into the run folder, not a worktree in the QA checkout.

*2026-12-17, from FAC-75, approved in the Inbox.*

## client/eslint.config.js lints every .js file under client/ including client/public/, wi...

client/eslint.config.js lints every .js file under client/ including client/public/, with js.configs.recommended, so a public script needs a comment inside an empty catch {} (no-empty).

*2026-12-17, from FAC-83, approved in the Inbox.*

## Any card that touches the Google Fonts link will hit the QA host guard (fonts.googleapi...

Any card that touches the Google Fonts link will hit the QA host guard (fonts.googleapis.com is not allowed): stub css2 with Playwright route interception, serve Google's Inter TTF from the google/fonts GitHub repo, and expect the live-response check to end BLOCKED real-third-party unless the host is added to qa-hosts.json.

*2026-12-17, from FAC-85, approved in the Inbox.*

## infrastructure/counter-proxy/package.json has no runtime dependencies on purpose (FAC-8...

infrastructure/counter-proxy/package.json has no runtime dependencies on purpose (FAC-88): the nodejs22.x Lambda runtime provides @aws-sdk; anything needed only for tests goes in devDependencies, which sam build omits.

*2026-12-17, from FAC-197, approved in the Inbox.*

## Factory PRs target dev and are squash-merged there; main only moves on a release, so or...

Factory PRs target dev and are squash-merged there; main only moves on a release, so origin/main and any local main can lag origin/dev (card branches are cut from dev). Judge a card's own change with `git diff origin/dev...HEAD`, the merge-base with origin/dev, or the card's own commit (`git diff SHA~1 SHA`), never `git diff main` or `git diff origin/main`: they list earlier cards' files (for example infrastructure/counter-proxy/package*.json), so judge 'no package change' criteria on the card's own commit and the client/ package files.

*2026-12-18, merged from FAC-197, FAC-198, FAC-202, FAC-196 by FAC-329.*

## deploy.yml changes cannot be run from the factory; @action-validator/cli (npx, run from...

deploy.yml changes cannot be run from the factory; @action-validator/cli (npx, run from the QA run folder) validates the workflow schema offline and rejects a bad key, which is a useful positive-controlled check alongside js-yaml.

*2026-12-17, from FAC-194, approved in the Inbox.*

## SAM isn't installed on the QA host, but `pip install aws-sam-cli` into a venv in the ru...

SAM isn't installed on the QA host, but `pip install aws-sam-cli` into a venv in the run folder and running `sam build -t infrastructure/counter-proxy/template.yaml --build-dir <run folder>` from a git-archive copy shows exactly what the Lambda bundle ships, with no AWS access. In Git Bash, prefix `git show origin/dev:<path>` with MSYS_NO_PATHCONV=1 or the path gets mangled.

*2026-12-17, from FAC-197, approved in the Inbox.*

## Check that App.jsx is untouched with 'git log <merge-base with origin/dev>..HEAD -- cli...

Check that App.jsx is untouched with 'git log <merge-base with origin/dev>..HEAD -- client/src/App.jsx', not 'git diff main'.

*2026-12-18, merged from FAC-198 by FAC-329.*

## Line numbers quoted on cards for client/src/index.css and App.css can be a few lines of...

Line numbers quoted on cards for client/src/index.css and App.css can be a few lines off; match on selectors, not line numbers. The 'one definition each' grep for '.project-card {' also counts the legitimate rule inside the max-width: 800px media query.

*2026-12-17, from FAC-204, approved in the Inbox.*

## The page loads Inter from fonts.googleapis.com, so blocking outside hosts in Playwright...

The page loads Inter from fonts.googleapis.com, so blocking outside hosts in Playwright changes the header height (78 vs 77 px at 1280, 99 vs 97 px at phone widths). Allow the Google Fonts hosts and block only the rest when measuring layout.

*2026-12-18, merged from FAC-82 by FAC-329.*

## The deploy workflow's S3 commands can be tested without AWS: pip install awscli and mot...

The deploy workflow's S3 commands can be tested without AWS: pip install awscli and moto[server] into a venv in the run folder, start moto_server on a FACTORY_PORT port, and run the step commands from client/ with the aws command pointed at the local server through --endpoint-url and dummy AWS_* env vars.

*2026-12-18, merged from FAC-195 by FAC-329.*

## client/ has `npm test` (vitest) and CI runs it, although FACTORY.md says there are no u...

client/ has `npm test` (vitest) and CI runs it, although FACTORY.md says there are no unit tests.

*2026-12-18, merged from FAC-90 by FAC-329.*

## In cadendengel, check-site.sh needs curl --fail so that --retry-all-errors retries 4xx...

In cadendengel, check-site.sh needs curl --fail so that --retry-all-errors retries 4xx answers; with --fail, --write-out '%{http_code}' still prints the final code. Test retries against a local stub that answers a fixed sequence of codes, because QA cannot reach the live site.

*2026-12-17, from FAC-254, approved in the Inbox.*
