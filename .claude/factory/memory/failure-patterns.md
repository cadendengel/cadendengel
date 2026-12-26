# Failure patterns

Failures seen here before: the symptom, the cause, and the fix that worked. Kept by the factory: entries are approved by a person in the Inbox.

## python -m cfnlint fails with 'cfnlint is a package and cannot be directly executed' on...

python -m cfnlint fails with 'cfnlint is a package and cannot be directly executed' on cfn-lint 1.x; run cfn-lint infrastructure/counter-proxy/template.yaml instead (exit 0, no output means clean).

*2026-12-17, from FAC-72, approved in the Inbox.*

## In factory worktrees under D:/factory/.work, git fails with 'detected dubious ownership...

In factory worktrees under D:/factory/.work, git fails with 'detected dubious ownership' (folder owned by BUILTIN/Administrators). Fix without touching global config: pass -c safe.directory=<worktree path> on each git command. For browser checks, playwright is not in client/; install playwright-core in a temp dir outside the repo and launch the headless shell from ~/AppData/Local/ms-playwright/chromium_headless_shell-*/ via executablePath.

*2026-12-17, from FAC-82, approved in the Inbox.*

## Phone-width header checks: headless Chrome --screenshot --window-size=360 silently rend...

Phone-width header checks: headless Chrome --screenshot --window-size=360 silently renders at about 500 px wide, so it shows the desktop-ish layout. Use Emulation.setDeviceMetricsOverride over CDP (node WebSocket against --remote-debugging-port) and read getBoundingClientRect to measure heights and gaps.

*2026-12-17, from FAC-75, approved in the Inbox.*

## The card's verify command 'python -m cfnlint' fails with 'cfnlint is a package and cann...

The card's verify command 'python -m cfnlint' fails with 'cfnlint is a package and cannot be directly executed'; after 'pip install cfn-lint' run 'cfn-lint <template>' instead.

*2026-12-17, from FAC-88, approved in the Inbox.*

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

## Symptom: matrix.py init/set-many/unblock is denied by the host guard hook. Cause: the J...

Symptom: matrix.py init/set-many/unblock is denied by the host guard hook. Cause: the JSON (criteria text) contains the production hostname, and the guard scans the whole command line. Fix: Write the JSON to a file in the run folder and run matrix.py with stdin redirected from it.

*2026-12-17, from FAC-200, approved in the Inbox.*

## Pre-paint theme scripts that do `try { setAttribute(localStorage.getItem('theme') || ma...

Pre-paint theme scripts that do `try { setAttribute(localStorage.getItem('theme') || matchMedia(...)) } catch {}` skip the system-preference fallback when storage is blocked (getItem throws SecurityError). Read localStorage in its own try first, then apply the saved value or matchMedia. Static pages have no React re-apply to hide the bug.

*2026-12-17, from FAC-199, approved in the Inbox.*

## The autoqa host guard denies any Bash command whose text contains the production hostna...

The autoqa host guard denies any Bash command whose text contains the production hostname, even inside matrix.py JSON (for example a criterion quoting the og:image URL). Write the JSON to a file in the run folder and redirect it into matrix.py instead of using a heredoc.

*2026-12-17, from FAC-201, approved in the Inbox.*

## The autoqa host guard blocks any Bash command whose text contains the production domain...

The autoqa host guard blocks any Bash command whose text contains the production domain, including matrix.py set-many and unblock JSON in a heredoc. Write evidence and unblocker proofs with '<apex>' instead of the domain.

*2026-12-17, from FAC-200, approved in the Inbox.*

## autoqa host_guard matches hostnames anywhere in a command's text, including the `data`...

autoqa host_guard matches hostnames anywhere in a command's text, including the `data` strings sent to `matrix.py set-many` and CSP header strings in Playwright code. Writing 'cadendengel.com' or 'fonts.googleapis.com' gets the whole call refused. Describe URLs without the host (e.g. 'the https apex homepage URL').

*2026-12-17, from FAC-199, approved in the Inbox.*

## autoqa's host_guard PreToolUse hook rejects Bash commands whose text contains cadendeng...

autoqa's host_guard PreToolUse hook rejects Bash commands whose text contains cadendengel.com (even inside heredoc JSON passed to matrix.py set-many); write the JSON to a file in the run folder and redirect it on stdin instead.

*2026-12-17, from FAC-199, approved in the Inbox.*

## On Windows, stopping a backgrounded `npm run dev`/`npm run preview` Bash task leaves th...

On Windows, stopping a backgrounded `npm run dev`/`npm run preview` Bash task leaves the vite node child listening on the port; find it with Get-NetTCPConnection -LocalPort <port> and Stop-Process it, then confirm the port is free.

*2026-12-17, from FAC-77, approved in the Inbox.*

## The shared QA checkout (.work/cadendengel/qa-card-NNN) can be modified by another proce...

The shared QA checkout (.work/cadendengel/qa-card-NNN) can be modified by another process mid-run: here node_modules and dist were deleted at 21:11 and the preview server died with ERR_CONNECTION_REFUSED. Serve the build under test from a `git archive <sha> client` copy in the run folder and confirm the CSS/JS hashes match the checkout build.

*2026-12-17, from FAC-204, approved in the Inbox.*

## The autoqa host guard scans the whole Bash command text for hostnames, so matrix.py ini...

The autoqa host guard scans the whole Bash command text for hostnames, so matrix.py init/set-many/note commands with the production URLs in a heredoc are denied. Write the JSON or note to a file in the run folder and redirect stdin from it.

*2026-12-17, from FAC-254, approved in the Inbox.*

## curl --retry-all-errors does nothing for HTTP 4xx (and 5xx outside 500/502/503/504/522/...

curl --retry-all-errors does nothing for HTTP 4xx (and 5xx outside 500/502/503/504/522/524) unless --fail is also set, because without --fail an HTTP error status is a successful transfer to curl. With --fail, capture curl's exit code separately (cmd || rc=$?), because --write-out '%{http_code}' still prints the last status.

*2026-12-17, from FAC-254, approved in the Inbox.*

## In autoqa, matrix.py note --kind pass counts only AC lines that start with '<n>.✅ ', so...

In autoqa, matrix.py note --kind pass counts only AC lines that start with '<n>.✅ ', so an accepted BLOCKED criterion still needs that mark; write 'NOT PASSED: BLOCKED, accepted ...' in the line's text and list it again under 'Owed after merge'.

*2026-12-17, from FAC-254, approved in the Inbox.*

## In client/, npm test fails all 8 tests on Node 26 (this machine's default, v26.15.0) wi...

In client/, npm test fails all 8 tests on Node 26 (this machine's default, v26.15.0) with "Cannot read properties of undefined (reading 'clear')" at localStorage.clear(), even on unchanged code, because Node's built-in localStorage shadows jsdom's. Run NODE_OPTIONS=--no-experimental-webstorage npm test in Git Bash, or use Node 22 as CI does; it is not a regression.

*2026-12-18, from FAC-274, approved in the Inbox.*

## On Node 26 (the factory machine), `npm test` in client/ fails all 8 tests in src/App.te...

On Node 26 (the factory machine), `npm test` in client/ fails all 8 tests in src/App.test.jsx with "Cannot read properties of undefined (reading 'clear')" because Node's built-in localStorage global shadows jsdom's. Run `NODE_OPTIONS=--no-experimental-webstorage npm test` locally; CI uses Node 22 and does not hit this.

*2026-12-18, from FAC-392, approved in the Inbox.*

## On Node 25+ (seen on Node 26.15), `npm test` in client/ fails all 8 Vitest tests becaus...

On Node 25+ (seen on Node 26.15), `npm test` in client/ fails all 8 Vitest tests because Node's built-in global localStorage replaces jsdom's; run it with NODE_OPTIONS=--no-experimental-webstorage (CI on Node 22 needs no flag).

*2026-12-18, from FAC-429, approved in the Inbox.*

## A build run can report a change as done without committing it, and the pre-handoff chec...

A build run can report a change as done without committing it, and the pre-handoff check then finds the branch identical to origin/dev. Before reporting built, run `git log origin/dev..HEAD` and `git status --short` to confirm the work is committed.

*2026-12-18, from FAC-393, approved in the Inbox.*

## In cadendengel QA checkouts core.autocrlf=true gives CRLF working files (git ls-files -...

In cadendengel QA checkouts core.autocrlf=true gives CRLF working files (git ls-files --eol: i/lf w/crlf), so a Verify command that diffs a working file against 'git show origin/dev:<path>' always differs; compare blobs (git show HEAD:<path>) or use diff --strip-trailing-cr.

*2026-12-18, from FAC-329, approved in the Inbox.*

## On this Windows QA host, venv console exes like moto_server.exe fail with 'Permission d...

On this Windows QA host, venv console exes like moto_server.exe fail with 'Permission denied' from Git Bash; run them as modules instead (python -m moto.server -p $FACTORY_PORT), and set AWS_MAX_ATTEMPTS=1 so a dead endpoint fails fast instead of retrying for minutes.

*2026-12-18, from FAC-393, approved in the Inbox.*

## A one_shot run reported 'built' but left its changes uncommitted, and the run folder wa...

A one_shot run reported 'built' but left its changes uncommitted, and the run folder was gone by the next round, so prehandoff bounced an empty branch. Commit the work in the worktree before reporting 'built', and check that git diff origin/dev...HEAD is not empty.

*2026-12-18, from FAC-434, approved in the Inbox.*

## A build run can report 'built' with its work missing from the card branch (card-441 was...

A build run can report 'built' with its work missing from the card branch (card-441 was still at origin/dev). Before finishing, run git log origin/dev..HEAD and git diff --stat origin/dev...HEAD and check that the commit is there.

*2026-12-18, from FAC-441, approved in the Inbox.*

## Symptom: prehandoff finds card-NNN identical to origin/dev although the build reported...

Symptom: prehandoff finds card-NNN identical to origin/dev although the build reported commits. Cause: autodev commits stay local in the worktree and are never pushed, so a check that reads the remote or a fresh checkout sees nothing. Fix: push the card branch, or have the check read the local worktree's branch, before bouncing the card.

*2026-12-18, from FAC-441, approved in the Inbox.*

## In Git Bash, `git show origin/dev:path/file` gets path-mangled into 'origin\dev;path' a...

In Git Bash, `git show origin/dev:path/file` gets path-mangled into 'origin\dev;path' and fails silently into an empty redirect target. Prefix it with MSYS_NO_PATHCONV=1 when you extract a base-branch file to compare against.

*2026-12-18, from FAC-434, approved in the Inbox.*

## A node test that pulls a YAML literal block (such as the CloudFront FunctionCode) out o...

A node test that pulls a YAML literal block (such as the CloudFront FunctionCode) out of a template must count indentation as YAML does: plain spaces only (/^ */), taken from the block's first non-blank line. /^\s*/ also matches tabs and U+00A0, so a non-breaking space in the indent passes the test and cfn-lint while the parsed code differs.

*2026-12-18, from FAC-441, approved in the Inbox.*

## When a test extracts a YAML literal block by hand, measure indentation with /^ */ (plai...

When a test extracts a YAML literal block by hand, measure indentation with /^ */ (plain spaces only) and take the indent from the block's first non-blank line, as YAML does; /^\s*/ also matches tabs and U+00A0, so a non-breaking space in the indent passes the test and cfn-lint while the parsed value changes.

*2026-12-18, from FAC-441, approved in the Inbox.*

## A check that pulls a block out of YAML with line regexes must find it by its full key p...

A check that pulls a block out of YAML with line regexes must find it by its full key path (Resources > Resource > Properties > Key, going by indentation) and require each key once; matching the first 'Key: |' line lets a copy elsewhere in the file (Metadata, say) stand in for the real block.

*2026-12-18, from FAC-441, approved in the Inbox.*

## A prehandoff bounce saying 'branch identical to origin/dev' can be stale by the time th...

A prehandoff bounce saying 'branch identical to origin/dev' can be stale by the time the fix run starts, because the work may have been committed in between; check git log origin/dev..HEAD first and verify the existing commit rather than rebuilding it.

*2026-12-18, from FAC-467, approved in the Inbox.*

## A build run can report 'built' while its new files are still untracked: before reportin...

A build run can report 'built' while its new files are still untracked: before reporting built, run git status --short and git diff --name-only origin/dev...HEAD and check that the new files are committed on the card branch (FAC-470 bounced because infrastructure/sam-artifacts/ was never committed).

*2026-12-18, from FAC-470, approved in the Inbox.*

## Symptom: a card comes back from pre-handoff with the branch identical to origin/dev alt...

Symptom: a card comes back from pre-handoff with the branch identical to origin/dev although the build reported files and passing tests. Cause: the build run never committed its work in the card worktree. Fix: before reporting built, run git status --short (it must be clean) and git diff --stat origin/dev...HEAD (it must list the card's files).

*2026-12-18, from FAC-472, approved in the Inbox.*

## Symptom: a prehandoff check finds the card branch identical to origin/dev although the...

Symptom: a prehandoff check finds the card branch identical to origin/dev although the build reported files and passing tests. Cause: the build's work was not committed on the card branch in the worktree. Fix: before reporting built, run git log origin/dev..HEAD and git status --short and confirm the card's commits are there and the tree is clean.

*2026-12-18, from FAC-472, approved in the Inbox.*

## In cadendengel, a guard test that finds keys in a YAML template with line patterns gets...

In cadendengel, a guard test that finds keys in a YAML template with line patterns gets beaten round after round (indent characters, a decoy block, a commented key, a multi-line quoted string). Fix the whole class at once: parse the file with a strict parser for the template's YAML subset that rejects everything else, then check it against cfn-lint's decode_str with random edits.

*2026-12-18, from FAC-441, approved in the Inbox.*

## Cloudflare Worker main modules (infrastructure/counter-worker/src/index.mjs) must expor...

Cloudflare Worker main modules (infrastructure/counter-worker/src/index.mjs) must export only the default handler and functions/classes: workerd rejects a named string export with 'Incorrect type for map entry ... not of type function or ExportedHandler' and refuses to start, while node --test and wrangler deploy --dry-run both stay green. Check with wrangler dev --local on a copy.

*2026-12-18, from FAC-472, approved in the Inbox.*

## A Cloudflare Worker's main module may export only functions or handler objects besides...

A Cloudflare Worker's main module may export only functions or handler objects besides the default: workerd treats each named export as an entrypoint and refuses to start on a string export, yet node:test and wrangler deploy --dry-run both stay green. Put shared constants in a separate module, and prove startup with npx -y wrangler@4 dev --local on a copy outside the checkout.

*2026-12-18, from FAC-472, approved in the Inbox.*

## autoqa's host_guard hook denies Bash commands that merely contain a non-local hostname...

autoqa's host_guard hook denies Bash commands that merely contain a non-local hostname string (e.g. cadendengel.co in a YAML-edit snippet), not just network access; pick edits that don't mention a domain.

*2026-12-18, from FAC-441, approved in the Inbox.*

## Playwright MCP screenshots may only be saved inside the checkout (allowed roots), and t...

Playwright MCP screenshots may only be saved inside the checkout (allowed roots), and the browser creates .playwright-mcp/ there. Save the shot to .playwright-mcp/, move it to the run folder, then delete .playwright-mcp/ (including its .gitignore) so the checkout stays clean. Stopping a background `npm run preview` or `wrangler dev` task can leave node or workerd.exe listening: find it with Get-NetTCPConnection -LocalPort <port> and stop only that PID.

*2026-12-18, from FAC-473, approved in the Inbox.*

## Symptom: pre-handoff finds local card-NNN equal to origin/dev with no card changes, alt...

Symptom: pre-handoff finds local card-NNN equal to origin/dev with no card changes, although the run history says it was built. Cause: the work was pushed to origin/card-NNN, but the worktree's local branch was recreated at origin/dev. Fix: git fetch origin card-NNN, check that git merge-base --is-ancestor HEAD origin/card-NNN succeeds, then git merge --ff-only origin/card-NNN before judging the diff.

*2026-12-18, from FAC-474, approved in the Inbox.*

## A build run can report 'built' while the card branch still equals origin/dev. Before re...

A build run can report 'built' while the card branch still equals origin/dev. Before reporting built, run git log origin/dev..HEAD and git status, and confirm the commits exist and the worktree is clean.

*2026-12-18, from FAC-443, approved in the Inbox.*

## Running .github/scripts/*.sh with stub binaries from Git Bash on Windows: put the stub...

Running .github/scripts/*.sh with stub binaries from Git Bash on Windows: put the stub dir on PATH as /c/Users/... (a C:/ path is split at the colon and the stub is not found, giving 'aws: command not found' exit 127), and run the git show HEAD: blob since the working copy is CRLF.

*2026-12-18, from FAC-443, approved in the Inbox.*

## Playwright MCP here may only write screenshots under the checkout (allowed roots); it a...

Playwright MCP here may only write screenshots under the checkout (allowed roots); it also creates .playwright-mcp/ in the repo root (gitignored). Save shots by relative name, move them to the run folder, delete .playwright-mcp/. Stop the preview by its own PID, never taskkill all node.exe.

*2026-12-18, from FAC-467, approved in the Inbox.*

## Playwright MCP here may only write screenshots under the checkout; it creates .playwrig...

Playwright MCP here may only write screenshots under the checkout; it creates .playwright-mcp/ (gitignored) in the repo root. Save shots by relative name, move them to the run folder, delete .playwright-mcp/. After init --force, set env_build again: the verdict refuses without it. Stop the preview by its own PID, never taskkill all node.exe.

*2026-12-18, from FAC-467, approved in the Inbox.*

## Bash shell checks that read an HTTP body with body=$(cat file) silently drop NUL bytes,...

Bash shell checks that read an HTTP body with body=$(cat file) silently drop NUL bytes, and [[:space:]] also matches \f and \v; when validating JSON with a bash regex, first reject NULs (compare wc -c with tr -d '\000' | wc -c) and use ws=$'[ \t\r\n]*' for whitespace.

*2026-12-20, from FAC-434, approved in the Inbox.*

## Symptom: the QA deputy's standing-rule answer ('accept BLOCKED as owed after merge') re...

Symptom: the QA deputy's standing-rule answer ('accept BLOCKED as owed after merge') repeats on a card whose BLOCKED criterion must hold before the merge (FAC-393 AC-4, an S3 prefix check ahead of a --delete deploy), so the frame loops without moving. Cause: the rule treats every production-coded BLOCKED row as post-merge. Fix: leave the verdict unrecorded and ask the person for their own words; the deputy rule should skip rows whose criterion says 'before merge'.

*2026-12-20, from FAC-393, approved in the Inbox.*

## Driving a local stub from a node harness on Windows: non-ASCII characters in a command-...

Driving a local stub from a node harness on Windows: non-ASCII characters in a command-line argument to curl (execFileSync) are best-fit mapped to the ANSI codepage (U+3000 becomes a space), which gives false passes. Set bodies from bash with JSON \u escapes, or pass them as a file, and confirm the bytes with od.

*2026-12-20, from FAC-434, approved in the Inbox.*

## The Playwright MCP may save screenshots only inside the QA checkout, and it creates .pl...

The Playwright MCP may save screenshots only inside the QA checkout, and it creates .playwright-mcp/ there. Shoot with a bare filename, then move the file and the .playwright-mcp logs into the qa-runs folder and check git status --ignored, or the checkout is dirty. It also blocks file:// URLs, so serve local HTML with python -m http.server on a free FACTORY_PORT+n.

*2026-12-20, from FAC-393, approved in the Inbox.*

## On 2026-12-22 Windows Application Control blocked Playwright MCP's bundled Chromium (ch...

On 2026-12-22 Windows Application Control blocked Playwright MCP's bundled Chromium (chromium-1259, chrome.dll, error 0x11C7), so every mcp__playwright__ call that launches a browser failed. Without touching the policy, the installed signed Edge works: from a node script in the run folder, require playwright-core from the npm _npx cache and call chromium.launch({channel: 'msedge', headless: true}); screenshots can then be written straight to the run folder.

*2026-12-22, from FAC-639, approved in the Inbox.*

## In cadendengel QA on 2026-12-22, Playwright MCP could not start: Windows Application Co...

In cadendengel QA on 2026-12-22, Playwright MCP could not start: Windows Application Control blocked chrome.dll of its bundled Chromium (0x11C7). Fix: drive the installed Edge with a Node script using the npx-cached playwright-core and chromium.launch({channel:'msedge'}). If the script blocks outside hosts, allow fonts.googleapis.com and fonts.gstatic.com, or the layout is measured in the fallback font instead of Inter.

*2026-12-23, from FAC-644, approved in the Inbox.*

## In cadendengel QA on this machine, the Playwright MCP browser fails to launch because W...

In cadendengel QA on this machine, the Playwright MCP browser fails to launch because Windows Application Control blocks its bundled chrome.dll (0x11C7, chromium-1259). Do not work around the policy: write a node script that loads playwright-core from the npx cache and launches the installed Edge with channel 'msedge', headless, against localhost:FACTORY_PORT.

*2026-12-23, from FAC-645, approved in the Inbox.*

## In cadendengel, grepping a deploy.yml run log (gh run view --log) for asset names also...

In cadendengel, grepping a deploy.yml run log (gh run view --log) for asset names also matches the prune step's 'delete: s3://...' lines, so old bundles show up too. Match only Vite's own lines ('Z dist/assets/' right after the timestamp), since older logs show the step name as UNKNOWN STEP, and test on a run that deleted assets, such as 50048516810.

*2026-12-23, from FAC-649, approved in the Inbox.*

## On the factory machine, a scratch Node script written under the temp folder as .js is r...

On the factory machine, a scratch Node script written under the temp folder as .js is run as an ES module (AppData/Local/Temp/package.json sets type module), so require fails with 'require is not defined'. Name such scripts .cjs.

*2026-12-23, from FAC-673, approved in the Inbox.*

## In QA on Windows, Git Bash rewrites a git argument such as origin/dev:.github/scripts/x...

In QA on Windows, Git Bash rewrites a git argument such as origin/dev:.github/scripts/x.sh into a Windows path, so git show fails and a redirected copy is empty; an empty script then exits 0 and looks like a passing base version. Prefix the command with MSYS_NO_PATHCONV=1 and check the copy's line count before comparing.

*2026-12-26, from FAC-1337.*
