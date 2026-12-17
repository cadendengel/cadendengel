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
