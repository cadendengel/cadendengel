# Failure patterns

Failures seen here before: the symptom, the cause, and the fix that worked. Kept by the factory: entries are approved by a person in the Inbox.

## In factory worktrees under D:/factory/.work, git fails with 'detected dubious ownership...

In factory worktrees under D:/factory/.work, git fails with 'detected dubious ownership' (folder owned by BUILTIN/Administrators). Fix without touching global config: pass -c safe.directory=<worktree path> on each git command. For browser checks, playwright is not in client/; install playwright-core in a temp dir outside the repo and launch the headless shell from ~/AppData/Local/ms-playwright/chromium_headless_shell-*/ via executablePath.

*2026-12-17, from FAC-82, approved in the Inbox.*

## Phone-width header checks: headless Chrome --screenshot --window-size=360 silently rend...

Phone-width header checks: headless Chrome --screenshot --window-size=360 silently renders at about 500 px wide, so it shows the desktop-ish layout. Use Emulation.setDeviceMetricsOverride over CDP (node WebSocket against --remote-debugging-port) and read getBoundingClientRect to measure heights and gaps.

*2026-12-17, from FAC-75, approved in the Inbox.*

## Before shaping a dependency-bump card with a 'no major bumps' rule, run `npm view <pkg>...

Before shaping a dependency-bump card with a 'no major bumps' rule, run `npm view <pkg>@<target> dependencies`: a minor release can raise a transitive dependency's major (eslint 10.17.0 needs minimatch ^11), so the rule then conflicts with the requested version and the card bounces.

*2026-12-17, from FAC-90, approved in the Inbox.*

## Building inside the QA checkout leaves client/node_modules, which git clean -fdx on Win...

Building inside the QA checkout leaves client/node_modules, which git clean -fdx on Windows can fail to remove ('Directory not empty') and so fails the QA attempt; building and serving a `git archive <sha>` copy in the run folder avoids it, and serve-with-headers.mjs works from the copy because it resolves client/dist relative to its own path.

*2026-12-17, from FAC-83, approved in the Inbox.*

## Comparing head and base builds in two Playwright tabs gives false differences: the back...

Comparing head and base builds in two Playwright tabs gives false differences: the background tab's requestAnimationFrame is paused, so its rAF-driven scroll effects don't update until a screenshot brings it forward. Load both URLs one after the other in a single foreground page.

*2026-12-17, from FAC-86, approved in the Inbox.*

## In client/, `npm install <pkg>` with npm 10.9.x (Node 22 default) fails with "Cannot re...

In client/, `npm install <pkg>` with npm 10.9.x (Node 22 default) fails with "Cannot read properties of null (reading 'edgesOut')" in #loadPeerSet, caused by vite 8's optional peer @vitejs/devtools -> vitest@* chain. Run `npx -y npm@11 install ...` instead; the resulting lock still works with npm 10's `npm ci`.

*2026-12-17, from FAC-198, approved in the Inbox.*

## Pre-paint theme scripts that do `try { setAttribute(localStorage.getItem('theme') || ma...

Pre-paint theme scripts that do `try { setAttribute(localStorage.getItem('theme') || matchMedia(...)) } catch {}` skip the system-preference fallback when storage is blocked (getItem throws SecurityError). Read localStorage in its own try first, then apply the saved value or matchMedia. Static pages have no React re-apply to hide the bug.

*2026-12-17, from FAC-199, approved in the Inbox.*

## On Windows, stopping a backgrounded `npm run dev`/`npm run preview` Bash task leaves th...

On Windows, stopping a backgrounded `npm run dev`/`npm run preview` Bash task leaves the vite node child listening on the port; find it with Get-NetTCPConnection -LocalPort <port> and Stop-Process it, then confirm the port is free.

*2026-12-17, from FAC-77, approved in the Inbox.*

## The shared QA checkout (.work/cadendengel/qa-card-NNN) can be modified by another proce...

The shared QA checkout (.work/cadendengel/qa-card-NNN) can be modified by another process mid-run: here node_modules and dist were deleted at 21:11 and the preview server died with ERR_CONNECTION_REFUSED. Serve the build under test from a `git archive <sha> client` copy in the run folder and confirm the CSS/JS hashes match the checkout build.

*2026-12-17, from FAC-204, approved in the Inbox.*

## curl --retry-all-errors does nothing for HTTP 4xx (and 5xx outside 500/502/503/504/522/...

curl --retry-all-errors does nothing for HTTP 4xx (and 5xx outside 500/502/503/504/522/524) unless --fail is also set, because without --fail an HTTP error status is a successful transfer to curl. With --fail, capture curl's exit code separately (cmd || rc=$?), because --write-out '%{http_code}' still prints the last status.

*2026-12-17, from FAC-254, approved in the Inbox.*

## In autoqa, matrix.py note --kind pass counts only AC lines that start with '<n>.✅ ', so...

In autoqa, matrix.py note --kind pass counts only AC lines that start with '<n>.✅ ', so an accepted BLOCKED criterion still needs that mark; write 'NOT PASSED: BLOCKED, accepted ...' in the line's text and list it again under 'Owed after merge'.

*2026-12-17, from FAC-254, approved in the Inbox.*

## In cadendengel QA checkouts core.autocrlf=true gives CRLF working files (git ls-files -...

In cadendengel QA checkouts core.autocrlf=true gives CRLF working files (git ls-files --eol: i/lf w/crlf), so a Verify command that diffs a working file against 'git show origin/dev:<path>' always differs; compare blobs (git show HEAD:<path>) or use diff --strip-trailing-cr.

*2026-12-18, from FAC-329, approved in the Inbox.*

## On this Windows QA host, venv console exes like moto_server.exe fail with 'Permission d...

On this Windows QA host, venv console exes like moto_server.exe fail with 'Permission denied' from Git Bash; run them as modules instead (python -m moto.server -p $FACTORY_PORT), and set AWS_MAX_ATTEMPTS=1 so a dead endpoint fails fast instead of retrying for minutes.

*2026-12-18, from FAC-393, approved in the Inbox.*

## Symptom: prehandoff finds card-NNN identical to origin/dev although the build reported...

Symptom: prehandoff finds card-NNN identical to origin/dev although the build reported commits. Cause: autodev commits stay local in the worktree and are never pushed, so a check that reads the remote or a fresh checkout sees nothing. Fix: push the card branch, or have the check read the local worktree's branch, before bouncing the card.

*2026-12-18, from FAC-441, approved in the Inbox.*

## A check that pulls a block out of YAML with line regexes must find it by its full key p...

A check that pulls a block out of YAML with line regexes must find it by its full key path (Resources > Resource > Properties > Key, going by indentation) and require each key once; matching the first 'Key: |' line lets a copy elsewhere in the file (Metadata, say) stand in for the real block.

*2026-12-18, from FAC-441, approved in the Inbox.*

## A prehandoff bounce saying 'branch identical to origin/dev' can be stale by the time th...

A prehandoff bounce saying 'branch identical to origin/dev' can be stale by the time the fix run starts, because the work may have been committed in between; check git log origin/dev..HEAD first and verify the existing commit rather than rebuilding it.

*2026-12-18, from FAC-467, approved in the Inbox.*

## In cadendengel, a guard test that finds keys in a YAML template with line patterns gets...

In cadendengel, a guard test that finds keys in a YAML template with line patterns gets beaten round after round (indent characters, a decoy block, a commented key, a multi-line quoted string). Fix the whole class at once: parse the file with a strict parser for the template's YAML subset that rejects everything else, then check it against cfn-lint's decode_str with random edits.

*2026-12-18, from FAC-441, approved in the Inbox.*

## Symptom: pre-handoff finds local card-NNN equal to origin/dev with no card changes, alt...

Symptom: pre-handoff finds local card-NNN equal to origin/dev with no card changes, although the run history says it was built. Cause: the work was pushed to origin/card-NNN, but the worktree's local branch was recreated at origin/dev. Fix: git fetch origin card-NNN, check that git merge-base --is-ancestor HEAD origin/card-NNN succeeds, then git merge --ff-only origin/card-NNN before judging the diff.

*2026-12-18, from FAC-474, approved in the Inbox.*

## Running .github/scripts/*.sh with stub binaries from Git Bash on Windows: put the stub...

Running .github/scripts/*.sh with stub binaries from Git Bash on Windows: put the stub dir on PATH as /c/Users/... (a C:/ path is split at the colon and the stub is not found, giving 'aws: command not found' exit 127), and run the git show HEAD: blob since the working copy is CRLF.

*2026-12-18, from FAC-443, approved in the Inbox.*

## Bash shell checks that read an HTTP body with body=$(cat file) silently drop NUL bytes,...

Bash shell checks that read an HTTP body with body=$(cat file) silently drop NUL bytes, and [[:space:]] also matches \f and \v; when validating JSON with a bash regex, first reject NULs (compare wc -c with tr -d '\000' | wc -c) and use ws=$'[ \t\r\n]*' for whitespace.

*2026-12-20, from FAC-434, approved in the Inbox.*

## Symptom: the QA deputy's standing-rule answer ('accept BLOCKED as owed after merge') re...

Symptom: the QA deputy's standing-rule answer ('accept BLOCKED as owed after merge') repeats on a card whose BLOCKED criterion must hold before the merge (FAC-393 AC-4, an S3 prefix check ahead of a --delete deploy), so the frame loops without moving. Cause: the rule treats every production-coded BLOCKED row as post-merge. Fix: leave the verdict unrecorded and ask the person for their own words; the deputy rule should skip rows whose criterion says 'before merge'.

*2026-12-20, from FAC-393, approved in the Inbox.*

## Driving a local stub from a node harness on Windows: non-ASCII characters in a command-...

Driving a local stub from a node harness on Windows: non-ASCII characters in a command-line argument to curl (execFileSync) are best-fit mapped to the ANSI codepage (U+3000 becomes a space), which gives false passes. Set bodies from bash with JSON \u escapes, or pass them as a file, and confirm the bytes with od.

*2026-12-20, from FAC-434, approved in the Inbox.*

## In cadendengel, grepping a deploy.yml run log (gh run view --log) for asset names also...

In cadendengel, grepping a deploy.yml run log (gh run view --log) for asset names also matches the prune step's 'delete: s3://...' lines, so old bundles show up too. Match only Vite's own lines ('Z dist/assets/' right after the timestamp), since older logs show the step name as UNKNOWN STEP, and test on a run that deleted assets, such as 50048516810.

*2026-12-23, from FAC-649, approved in the Inbox.*

## On the factory machine, a scratch Node script written under the temp folder as .js is r...

On the factory machine, a scratch Node script written under the temp folder as .js is run as an ES module (AppData/Local/Temp/package.json sets type module), so require fails with 'require is not defined'. Name such scripts .cjs.

*2026-12-23, from FAC-673, approved in the Inbox.*

## Symptom: 'python -m cfnlint' (also as a card's verify command) fails with 'cfnlint is a...

Symptom: 'python -m cfnlint' (also as a card's verify command) fails with 'cfnlint is a package and cannot be directly executed' on cfn-lint 1.x. Fix: after 'pip install cfn-lint' run 'cfn-lint <template>' instead, for example cfn-lint infrastructure/counter-proxy/template.yaml (exit 0, no output means clean).

*2026-12-17, from FAC-72, FAC-88, added to on 2026-12-27.*


## Symptom: autoqa's host_guard PreToolUse hook denies a Bash command that touches no netw...

Symptom: autoqa's host_guard PreToolUse hook denies a Bash command that touches no network, such as matrix.py init/set-many/unblock/note. Cause: the guard scans the whole command text for non-local hostnames, so a mention is enough: cadendengel.com or fonts.googleapis.com in heredoc JSON, criteria text (for example a quoted og:image URL), evidence `data` strings, CSP header strings in Playwright code, or cadendengel.co in a YAML-edit snippet. Fix: write the JSON or note to a file in the run folder and run matrix.py with stdin redirected from it, not a heredoc. Or leave the host out of the text: write '<apex>' or 'the https apex homepage URL' in evidence and unblocker proofs, and pick test edits that don't mention a domain.

*2026-12-17, from FAC-200, FAC-201, FAC-199, FAC-254, FAC-441, added to on 2026-12-27.*


## Symptom: on Node 25+ (seen on the factory machine's default, v26.15.0), `npm test` in c...

Symptom: on Node 25+ (seen on the factory machine's default, v26.15.0), `npm test` in client/ fails all 8 Vitest tests in src/App.test.jsx with "Cannot read properties of undefined (reading 'clear')" at localStorage.clear(), even on unchanged code. Cause: Node's built-in localStorage global shadows jsdom's; it is not a regression. Fix: run `NODE_OPTIONS=--no-experimental-webstorage npm test` in Git Bash, or use Node 22 as CI does, which needs no flag.

*2026-12-18, from FAC-274, FAC-392, FAC-429, added to on 2026-12-27.*


## Symptom: a card comes back from pre-handoff with its branch identical to origin/dev alt...

Symptom: a card comes back from pre-handoff with its branch identical to origin/dev although the build run reported 'built', with files and passing tests. Cause: the build run never committed its work on the card branch in the worktree; changes stayed uncommitted or new files untracked (FAC-470 bounced because infrastructure/sam-artifacts/ was never committed), and the run folder can be gone by the next round. Fix: commit the work in the worktree before reporting built, then run git log origin/dev..HEAD (the card's commits must be there), git status --short (it must be clean) and git diff --stat origin/dev...HEAD or git diff --name-only origin/dev...HEAD (it must list the card's files, new ones included).

*2026-12-18, from FAC-393, FAC-434, FAC-441, FAC-470, FAC-472, FAC-443, added to on 2026-12-27.*


## Symptom: a node test that extracts a YAML literal block by hand (such as the CloudFront...

Symptom: a node test that extracts a YAML literal block by hand (such as the CloudFront FunctionCode from a template) passes, and so does cfn-lint, while the parsed code differs. Cause: measuring indentation with /^\s*/ also matches tabs and U+00A0, so a non-breaking space in the indent goes unnoticed. Fix: count indentation as YAML does: plain spaces only (/^ */), taken from the block's first non-blank line.

*2026-12-18, from FAC-441, added to on 2026-12-27.*


## Symptom: workerd refuses to start a Cloudflare Worker with 'Incorrect type for map entr...

Symptom: workerd refuses to start a Cloudflare Worker with 'Incorrect type for map entry ... not of type function or ExportedHandler', while node --test and wrangler deploy --dry-run both stay green. Cause: workerd treats each named export of the main module (infrastructure/counter-worker/src/index.mjs) as an entrypoint, so a named string export is rejected; besides the default handler it may export only functions/classes or handler objects. Fix: put shared constants in a separate module, and prove startup with npx -y wrangler@4 dev --local on a copy outside the checkout.

*2026-12-18, from FAC-472, added to on 2026-12-27.*


## Symptom: Playwright MCP leaves the QA checkout dirty. Cause: it may save screenshots on...

Symptom: Playwright MCP leaves the QA checkout dirty. Cause: it may save screenshots only inside the checkout (allowed roots), and it creates .playwright-mcp/ (gitignored) in the repo root. Fix: save shots by a bare relative name or into .playwright-mcp/, move them and the .playwright-mcp logs into the run folder (qa-runs), delete .playwright-mcp/ including its .gitignore, and check git status --ignored. It also blocks file:// URLs: serve local HTML with python -m http.server on a free FACTORY_PORT+n. Stopping a background `npm run preview` or `wrangler dev` task can leave node or workerd.exe listening: find it with Get-NetTCPConnection -LocalPort <port> and stop only that PID, never taskkill all node.exe. After init --force, set env_build again: the verdict refuses without it.

*2026-12-18, from FAC-473, FAC-467, FAC-393, added to on 2026-12-27.*


## Symptom: every mcp__playwright__ call that launches a browser fails on this machine (se...

Symptom: every mcp__playwright__ call that launches a browser fails on this machine (seen 2026-12-22). Cause: Windows Application Control blocks chrome.dll of Playwright MCP's bundled Chromium (chromium-1259, error 0x11C7). Fix: do not touch or work around the policy; use the installed signed Edge. From a node script in the run folder, require playwright-core from the npm _npx cache and call chromium.launch({channel: 'msedge', headless: true}) against localhost:FACTORY_PORT; screenshots can then be written straight to the run folder. If the script blocks outside hosts, allow fonts.googleapis.com and fonts.gstatic.com, or the layout is measured in the fallback font instead of Inter.

*2026-12-22, from FAC-639, FAC-644, FAC-645, added to on 2026-12-27.*


## Symptom: in Git Bash on Windows, `git show origin/dev:path/file` (for example origin/de...

Symptom: in Git Bash on Windows, `git show origin/dev:path/file` (for example origin/dev:.github/scripts/x.sh) fails and the redirected copy is silently empty; an empty script then exits 0 and looks like a passing base version. Cause: Git Bash rewrites the argument into a Windows path ('origin\dev;path'). Fix: prefix the command with MSYS_NO_PATHCONV=1 when you extract a base-branch file, and check the copy's line count before comparing.

*2026-12-18, from FAC-434, FAC-1337, added to on 2026-12-27.*
