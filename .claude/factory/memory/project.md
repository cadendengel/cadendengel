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

Factory PRs target dev and are squash-merged there; main only moves on a release, so origin/main and any local main can lag origin/dev (card branches are cut from dev). Judge a card's own change with `git diff origin/dev...HEAD`, the merge-base with origin/dev, or the card's own commit (`git diff SHA~1 SHA`), never `git diff main` or `git diff origin/main`: they list earlier cards' files (for example infrastructure/counter-proxy/package*.json), so judge 'no package change' criteria on the card's own commit and the client/ package files. To check that one file (for example client/src/App.jsx) is untouched, run `git log <merge-base>..HEAD -- client/src/App.jsx`.

*2026-12-18, merged from FAC-197, FAC-198, FAC-202, FAC-196 by FAC-329.*

## deploy.yml changes cannot be run from the factory; @action-validator/cli (npx, run from...

deploy.yml changes cannot be run from the factory; @action-validator/cli (npx, run from the QA run folder) validates the workflow schema offline and rejects a bad key, which is a useful positive-controlled check alongside js-yaml.

*2026-12-17, from FAC-194, approved in the Inbox.*

## SAM isn't installed on the QA host, but `pip install aws-sam-cli` into a venv in the ru...

SAM isn't installed on the QA host, but `pip install aws-sam-cli` into a venv in the run folder and running `sam build -t infrastructure/counter-proxy/template.yaml --build-dir <run folder>` from a git-archive copy shows exactly what the Lambda bundle ships, with no AWS access. In Git Bash, prefix `git show origin/dev:<path>` with MSYS_NO_PATHCONV=1 or the path gets mangled.

*2026-12-17, from FAC-197, approved in the Inbox.*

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

## To compare the counter behaviour with origin/dev without dirtying the QA checkout, git-...

To compare the counter behaviour with origin/dev without dirtying the QA checkout, git-archive HEAD and origin/dev into the run folder, then npm ci, build and vite preview each on its own FACTORY_PORT slot; the vite counter stub answers /api/counter on preview too. Use fresh Playwright browser.newContext() contexts, since the default MCP context fails /api/counter requests.

*2026-12-18, from FAC-274, approved in the Inbox.*

## client/public/theme-init.js reads localStorage and matchMedia in one try, so blocked st...

client/public/theme-init.js reads localStorage and matchMedia in one try, so blocked storage skips the system-theme fallback; React re-applies the theme on the home page and hides it, but any static page that loads theme-init.js (e.g. 404.html) needs the two-try version.

*2026-12-18, from FAC-328, approved in the Inbox.*

## For infrastructure/counter-proxy IAM changes, cfn-lint (1.64) does not check inline SAM...

For infrastructure/counter-proxy IAM changes, cfn-lint (1.64) does not check inline SAM policy statements (it passes Effect: Maybe), so verify the role by running aws-sam-translator from a --target dir outside the repo and comparing its output with the origin/dev template's. Also, the Playwright MCP writes .playwright-mcp/ into the checkout root; it is gitignored, but delete it after a run.

*2026-12-18, from FAC-330, approved in the Inbox.*

## client tests (vitest + jsdom) fail on Node 26 with 'Cannot read properties of undefined...

client tests (vitest + jsdom) fail on Node 26 with 'Cannot read properties of undefined (reading clear)' because Node's built-in webstorage shadows jsdom's localStorage. Run them on Node 22 (the version CI pins), e.g. npx -p node@22 -- node node_modules/vitest/vitest.mjs run, or set NODE_OPTIONS=--no-experimental-webstorage.

*2026-12-18, from FAC-392, approved in the Inbox.*

## To check a CloudFormation template's ManageSiteSettings-style Fn::If/AWS::NoValue branc...

To check a CloudFormation template's ManageSiteSettings-style Fn::If/AWS::NoValue branches offline, load it with cfnlint.decode.decode (cfn-lint is already installed for the lint step) and resolve each condition in a small Python script; this checks both parameter values without AWS.

*2026-12-18, from FAC-441, approved in the Inbox.*

## On this machine (core.autocrlf=true) git archive HEAD infrastructure writes CRLF files,...

On this machine (core.autocrlf=true) git archive HEAD infrastructure writes CRLF files, so any scratch-copy check of the CloudFormation template that splits on '\n' sees '\r' at line ends; normalise to LF to match CI.

*2026-12-18, from FAC-441, approved in the Inbox.*

## CloudFront flat-rate (Free) plan eligibility for EEFOQLPBESWP hinges on settings only g...

CloudFront flat-rate (Free) plan eligibility for EEFOQLPBESWP hinges on settings only get-distribution-config shows (OAI vs OAC, ForwardedValues vs cache policies, a shared function or web ACL); Route 53 is optional, and a WAF web ACL must stay attached while on the plan.

*2026-12-18, from FAC-468, approved in the Inbox.*

## deploy.yml's deploy-counter-proxy job runs only on workflow_dispatch or when infrastruc...

deploy.yml's deploy-counter-proxy job runs only on workflow_dispatch or when infrastructure/counter-proxy/** or deploy.yml changes; re-running an old failed Deploy run replays its commit and its site deploy job too, so runbooks should say 'Re-run failed jobs' or start the workflow by hand on main.

*2026-12-18, from FAC-470, approved in the Inbox.*

## cfn-lint 1.63 does not check AWS::Budgets::Budget enum values (BudgetType BOGUS passes...

cfn-lint 1.63 does not check AWS::Budgets::Budget enum values (BudgetType BOGUS passes lint); check enum values against the CloudFormation reference, not lint alone. Playwright MCP here can only write screenshots under the checkout's .playwright-mcp (gitignored): move them to the run folder and remove the directory afterwards.

*2026-12-18, from FAC-467, approved in the Inbox.*

## Node CLIs in infrastructure/ that guard main with import.meta.url === pathToFileURL(pro...

Node CLIs in infrastructure/ that guard main with import.meta.url === pathToFileURL(process.argv[1]).href silently do nothing (exit 0) when started through a symlink or Windows junction; probe that path when a card adds such a CLI.

*2026-12-18, from FAC-475, approved in the Inbox.*

## The Playwright MCP may only write screenshots inside the QA checkout (its .playwright-m...

The Playwright MCP may only write screenshots inside the QA checkout (its .playwright-mcp folder, which git ignores). Save them there, move them to the run folder, then delete .playwright-mcp so the checkout stays clean.

*2026-12-18, from FAC-471, approved in the Inbox.*

## AWS CLI output redirected with > in Windows PowerShell 5.1 is UTF-16, which infrastruct...

AWS CLI output redirected with > in Windows PowerShell 5.1 is UTF-16, which infrastructure/cloudfront/free-plan-check.mjs cannot JSON.parse (exit 2); runbooks here should tell the person to use Git Bash or PowerShell 7 when saving configs for offline checkers.

*2026-12-18, from FAC-476, approved in the Inbox.*

## The Playwright MCP here only writes screenshots inside the QA checkout (.playwright-mcp...

The Playwright MCP here only writes screenshots inside the QA checkout (.playwright-mcp/); shoot there, move the files to the run folder, then delete .playwright-mcp so the checkout stays clean.

*2026-12-18, from FAC-442, approved in the Inbox.*

## On Windows, stopping the background `npm run preview` task leaves the vite node child l...

On Windows, stopping the background `npm run preview` task leaves the vite node child listening on FACTORY_PORT; find it with Get-NetTCPConnection -LocalPort <port> and Stop-Process it. Also, Playwright MCP may only write screenshots inside the checkout (.playwright-mcp/ is gitignored); shoot there and move them to the run folder.

*2026-12-18, from FAC-474, approved in the Inbox.*

## To check CloudFormation handler permissions offline, read cfn-lint's bundled schemas at...

To check CloudFormation handler permissions offline, read cfn-lint's bundled schemas at C:/Users/caden/AppData/Local/Programs/Python/Python313/Lib/site-packages/cfnlint/data/schemas (providers/us-east-2.json maps each type to resources/<hash>.json, then handlers.<op>.permissions); the autoqa host guard blocks schema.cloudformation.*.amazonaws.com. Also: in Git Bash, put stub dirs on PATH as /c/... paths, since C:/... breaks PATH splitting.

*2026-12-18, from FAC-443, approved in the Inbox.*

## Since FAC-474 (0835e28, 2026-12-18) infrastructure/counter-proxy/ no longer exists on d...

Since FAC-474 (0835e28, 2026-12-18) infrastructure/counter-proxy/ no longer exists on dev: the counter is a Cloudflare Worker in infrastructure/counter-worker/. Any card targeting the Lambda's template, boundary or IAM.md is superseded, and infrastructure/sam-artifacts/ (FAC-470) is now unused.

*2026-12-19, from FAC-471, approved in the Inbox.*
