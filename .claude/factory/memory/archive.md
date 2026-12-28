# Archived lessons

## python -m cfnlint fails with 'cfnlint is a package and cannot be directly executed' on...

python -m cfnlint fails with 'cfnlint is a package and cannot be directly executed' on cfn-lint 1.x; run cfn-lint infrastructure/counter-proxy/template.yaml instead (exit 0, no output means clean).

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-17, from FAC-72, approved in the Inbox.*

## The card's verify command 'python -m cfnlint' fails with 'cfnlint is a package and cann...

The card's verify command 'python -m cfnlint' fails with 'cfnlint is a package and cannot be directly executed'; after 'pip install cfn-lint' run 'cfn-lint <template>' instead.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-17, from FAC-88, approved in the Inbox.*

## Symptom: matrix.py init/set-many/unblock is denied by the host guard hook. Cause: the J...

Symptom: matrix.py init/set-many/unblock is denied by the host guard hook. Cause: the JSON (criteria text) contains the production hostname, and the guard scans the whole command line. Fix: Write the JSON to a file in the run folder and run matrix.py with stdin redirected from it.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-17, from FAC-200, approved in the Inbox.*

## The autoqa host guard denies any Bash command whose text contains the production hostna...

The autoqa host guard denies any Bash command whose text contains the production hostname, even inside matrix.py JSON (for example a criterion quoting the og:image URL). Write the JSON to a file in the run folder and redirect it into matrix.py instead of using a heredoc.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-17, from FAC-201, approved in the Inbox.*

## The autoqa host guard blocks any Bash command whose text contains the production domain...

The autoqa host guard blocks any Bash command whose text contains the production domain, including matrix.py set-many and unblock JSON in a heredoc. Write evidence and unblocker proofs with '<apex>' instead of the domain.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-17, from FAC-200, approved in the Inbox.*

## autoqa host_guard matches hostnames anywhere in a command's text, including the `data`...

autoqa host_guard matches hostnames anywhere in a command's text, including the `data` strings sent to `matrix.py set-many` and CSP header strings in Playwright code. Writing 'cadendengel.com' or 'fonts.googleapis.com' gets the whole call refused. Describe URLs without the host (e.g. 'the https apex homepage URL').

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-17, from FAC-199, approved in the Inbox.*

## autoqa's host_guard PreToolUse hook rejects Bash commands whose text contains cadendeng...

autoqa's host_guard PreToolUse hook rejects Bash commands whose text contains cadendengel.com (even inside heredoc JSON passed to matrix.py set-many); write the JSON to a file in the run folder and redirect it on stdin instead.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-17, from FAC-199, approved in the Inbox.*

## The autoqa host guard scans the whole Bash command text for hostnames, so matrix.py ini...

The autoqa host guard scans the whole Bash command text for hostnames, so matrix.py init/set-many/note commands with the production URLs in a heredoc are denied. Write the JSON or note to a file in the run folder and redirect stdin from it.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-17, from FAC-254, approved in the Inbox.*

## autoqa's host_guard hook denies Bash commands that merely contain a non-local hostname...

autoqa's host_guard hook denies Bash commands that merely contain a non-local hostname string (e.g. cadendengel.co in a YAML-edit snippet), not just network access; pick edits that don't mention a domain.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-441, approved in the Inbox.*

## In client/, npm test fails all 8 tests on Node 26 (this machine's default, v26.15.0) wi...

In client/, npm test fails all 8 tests on Node 26 (this machine's default, v26.15.0) with "Cannot read properties of undefined (reading 'clear')" at localStorage.clear(), even on unchanged code, because Node's built-in localStorage shadows jsdom's. Run NODE_OPTIONS=--no-experimental-webstorage npm test in Git Bash, or use Node 22 as CI does; it is not a regression.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-274, approved in the Inbox.*

## On Node 26 (the factory machine), `npm test` in client/ fails all 8 tests in src/App.te...

On Node 26 (the factory machine), `npm test` in client/ fails all 8 tests in src/App.test.jsx with "Cannot read properties of undefined (reading 'clear')" because Node's built-in localStorage global shadows jsdom's. Run `NODE_OPTIONS=--no-experimental-webstorage npm test` locally; CI uses Node 22 and does not hit this.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-392, approved in the Inbox.*

## On Node 25+ (seen on Node 26.15), `npm test` in client/ fails all 8 Vitest tests becaus...

On Node 25+ (seen on Node 26.15), `npm test` in client/ fails all 8 Vitest tests because Node's built-in global localStorage replaces jsdom's; run it with NODE_OPTIONS=--no-experimental-webstorage (CI on Node 22 needs no flag).

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-429, approved in the Inbox.*

## A build run can report a change as done without committing it, and the pre-handoff chec...

A build run can report a change as done without committing it, and the pre-handoff check then finds the branch identical to origin/dev. Before reporting built, run `git log origin/dev..HEAD` and `git status --short` to confirm the work is committed.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-393, approved in the Inbox.*

## A one_shot run reported 'built' but left its changes uncommitted, and the run folder wa...

A one_shot run reported 'built' but left its changes uncommitted, and the run folder was gone by the next round, so prehandoff bounced an empty branch. Commit the work in the worktree before reporting 'built', and check that git diff origin/dev...HEAD is not empty.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-434, approved in the Inbox.*

## A build run can report 'built' with its work missing from the card branch (card-441 was...

A build run can report 'built' with its work missing from the card branch (card-441 was still at origin/dev). Before finishing, run git log origin/dev..HEAD and git diff --stat origin/dev...HEAD and check that the commit is there.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-441, approved in the Inbox.*

## A build run can report 'built' while its new files are still untracked: before reportin...

A build run can report 'built' while its new files are still untracked: before reporting built, run git status --short and git diff --name-only origin/dev...HEAD and check that the new files are committed on the card branch (FAC-470 bounced because infrastructure/sam-artifacts/ was never committed).

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-470, approved in the Inbox.*

## Symptom: a card comes back from pre-handoff with the branch identical to origin/dev alt...

Symptom: a card comes back from pre-handoff with the branch identical to origin/dev although the build reported files and passing tests. Cause: the build run never committed its work in the card worktree. Fix: before reporting built, run git status --short (it must be clean) and git diff --stat origin/dev...HEAD (it must list the card's files).

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-472, approved in the Inbox.*

## Symptom: a prehandoff check finds the card branch identical to origin/dev although the...

Symptom: a prehandoff check finds the card branch identical to origin/dev although the build reported files and passing tests. Cause: the build's work was not committed on the card branch in the worktree. Fix: before reporting built, run git log origin/dev..HEAD and git status --short and confirm the card's commits are there and the tree is clean.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-472, approved in the Inbox.*

## A build run can report 'built' while the card branch still equals origin/dev. Before re...

A build run can report 'built' while the card branch still equals origin/dev. Before reporting built, run git log origin/dev..HEAD and git status, and confirm the commits exist and the worktree is clean.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-443, approved in the Inbox.*

## A node test that pulls a YAML literal block (such as the CloudFront FunctionCode) out o...

A node test that pulls a YAML literal block (such as the CloudFront FunctionCode) out of a template must count indentation as YAML does: plain spaces only (/^ */), taken from the block's first non-blank line. /^\s*/ also matches tabs and U+00A0, so a non-breaking space in the indent passes the test and cfn-lint while the parsed code differs.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-441, approved in the Inbox.*

## When a test extracts a YAML literal block by hand, measure indentation with /^ */ (plai...

When a test extracts a YAML literal block by hand, measure indentation with /^ */ (plain spaces only) and take the indent from the block's first non-blank line, as YAML does; /^\s*/ also matches tabs and U+00A0, so a non-breaking space in the indent passes the test and cfn-lint while the parsed value changes.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-441, approved in the Inbox.*

## Cloudflare Worker main modules (infrastructure/counter-worker/src/index.mjs) must expor...

Cloudflare Worker main modules (infrastructure/counter-worker/src/index.mjs) must export only the default handler and functions/classes: workerd rejects a named string export with 'Incorrect type for map entry ... not of type function or ExportedHandler' and refuses to start, while node --test and wrangler deploy --dry-run both stay green. Check with wrangler dev --local on a copy.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-472, approved in the Inbox.*

## A Cloudflare Worker's main module may export only functions or handler objects besides...

A Cloudflare Worker's main module may export only functions or handler objects besides the default: workerd treats each named export as an entrypoint and refuses to start on a string export, yet node:test and wrangler deploy --dry-run both stay green. Put shared constants in a separate module, and prove startup with npx -y wrangler@4 dev --local on a copy outside the checkout.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-472, approved in the Inbox.*

## Playwright MCP screenshots may only be saved inside the checkout (allowed roots), and t...

Playwright MCP screenshots may only be saved inside the checkout (allowed roots), and the browser creates .playwright-mcp/ there. Save the shot to .playwright-mcp/, move it to the run folder, then delete .playwright-mcp/ (including its .gitignore) so the checkout stays clean. Stopping a background `npm run preview` or `wrangler dev` task can leave node or workerd.exe listening: find it with Get-NetTCPConnection -LocalPort <port> and stop only that PID.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-473, approved in the Inbox.*

## Playwright MCP here may only write screenshots under the checkout (allowed roots); it a...

Playwright MCP here may only write screenshots under the checkout (allowed roots); it also creates .playwright-mcp/ in the repo root (gitignored). Save shots by relative name, move them to the run folder, delete .playwright-mcp/. Stop the preview by its own PID, never taskkill all node.exe.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-467, approved in the Inbox.*

## Playwright MCP here may only write screenshots under the checkout; it creates .playwrig...

Playwright MCP here may only write screenshots under the checkout; it creates .playwright-mcp/ (gitignored) in the repo root. Save shots by relative name, move them to the run folder, delete .playwright-mcp/. After init --force, set env_build again: the verdict refuses without it. Stop the preview by its own PID, never taskkill all node.exe.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-467, approved in the Inbox.*

## The Playwright MCP may save screenshots only inside the QA checkout, and it creates .pl...

The Playwright MCP may save screenshots only inside the QA checkout, and it creates .playwright-mcp/ there. Shoot with a bare filename, then move the file and the .playwright-mcp logs into the qa-runs folder and check git status --ignored, or the checkout is dirty. It also blocks file:// URLs, so serve local HTML with python -m http.server on a free FACTORY_PORT+n.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-20, from FAC-393, approved in the Inbox.*

## On 2026-12-22 Windows Application Control blocked Playwright MCP's bundled Chromium (ch...

On 2026-12-22 Windows Application Control blocked Playwright MCP's bundled Chromium (chromium-1259, chrome.dll, error 0x11C7), so every mcp__playwright__ call that launches a browser failed. Without touching the policy, the installed signed Edge works: from a node script in the run folder, require playwright-core from the npm _npx cache and call chromium.launch({channel: 'msedge', headless: true}); screenshots can then be written straight to the run folder.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-22, from FAC-639, approved in the Inbox.*

## In cadendengel QA on 2026-12-22, Playwright MCP could not start: Windows Application Co...

In cadendengel QA on 2026-12-22, Playwright MCP could not start: Windows Application Control blocked chrome.dll of its bundled Chromium (0x11C7). Fix: drive the installed Edge with a Node script using the npx-cached playwright-core and chromium.launch({channel:'msedge'}). If the script blocks outside hosts, allow fonts.googleapis.com and fonts.gstatic.com, or the layout is measured in the fallback font instead of Inter.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-23, from FAC-644, approved in the Inbox.*

## In cadendengel QA on this machine, the Playwright MCP browser fails to launch because W...

In cadendengel QA on this machine, the Playwright MCP browser fails to launch because Windows Application Control blocks its bundled chrome.dll (0x11C7, chromium-1259). Do not work around the policy: write a node script that loads playwright-core from the npx cache and launches the installed Edge with channel 'msedge', headless, against localhost:FACTORY_PORT.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-23, from FAC-645, approved in the Inbox.*

## In Git Bash, `git show origin/dev:path/file` gets path-mangled into 'origin\dev;path' a...

In Git Bash, `git show origin/dev:path/file` gets path-mangled into 'origin\dev;path' and fails silently into an empty redirect target. Prefix it with MSYS_NO_PATHCONV=1 when you extract a base-branch file to compare against.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-18, from FAC-434, approved in the Inbox.*

## In QA on Windows, Git Bash rewrites a git argument such as origin/dev:.github/scripts/x...

In QA on Windows, Git Bash rewrites a git argument such as origin/dev:.github/scripts/x.sh into a Windows path, so git show fails and a redirected copy is empty; an empty script then exits 0 and looks like a passing base version. Prefix the command with MSYS_NO_PATHCONV=1 and check the copy's line count before comparing.

Archived on 2026-12-27 from failure-patterns.md: joined.

*2026-12-26, from FAC-1337.*

## The plan checker flags literal XML tags such as <url> inside requirement text as placeh...

The plan checker flags literal XML tags such as <url> inside requirement text as placeholder text; describe elements in words (a url entry whose loc element is ...) instead of writing the tags.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-76, approved in the Inbox.*

## The plan checker reports any literal tag in angle brackets (such as <lastmod> or <url>)...

The plan checker reports any literal tag in angle brackets (such as <lastmod> or <url>) as placeholder text, one at a time; before submitting, grep the plan for '<[a-zA-Z/][^<>]*>' and write HTML/XML elements in words instead.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-76, approved in the Inbox.*

## The factory's plan check treats any angle-bracket token (for example a noscript or link...

The factory's plan check treats any angle-bracket token (for example a noscript or link tag) as placeholder text; describe HTML elements in words in plan fields instead of writing tags.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-85, approved in the Inbox.*

## The plan checker flags any angle-bracket token such as <title>, <url> or <tmpfile> as p...

The plan checker flags any angle-bracket token such as <title>, <url> or <tmpfile> as placeholder text, even inside a literal HTML string; describe tags in words and use shell variables like $url in plan files.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-254, approved in the Inbox.*

## A grep for `color: *var(--x)` also matches `border-color` and `border-bottom-color`. Wh...

A grep for `color: *var(--x)` also matches `border-color` and `border-bottom-color`. When a card's grep check conflicts with its keep-unchanged list, report it as a spec conflict instead of changing CSS to get past the grep.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-74, approved in the Inbox.*

## When an acceptance criterion greps for a CSS property such as `color:`, anchor the patt...

When an acceptance criterion greps for a CSS property such as `color:`, anchor the pattern (for example `(^|[^-])color:`) so it doesn't also match `border-color` or `background-color`; the unanchored pattern blocked card #74.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-74, approved in the Inbox.*

## In this repo a grep like "color: *var(--x)" also matches border-color and border-bottom...

In this repo a grep like "color: *var(--x)" also matches border-color and border-bottom-color lines; write CSS-property greps with a guard such as "(^|[^-])color:" so they only hit the color property. Also, 'client/' is not on the high-risk list: only .github/workflows/deploy.yml and infrastructure/ are, so a criterion fix in client CSS does not need a person.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-74, approved in the Inbox.*

## When shaping a dependency-bump card, run `npm view <pkg>@<target> dependencies` for eac...

When shaping a dependency-bump card, run `npm view <pkg>@<target> dependencies` for each target version and look for transitive majors (for example, eslint 10.17.0 pulls minimatch 11); a 'no package crosses a major' rule should either name direct dependencies only or list the forced transitive majors, or the build run stops on it.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-90, approved in the Inbox.*

## Shaping a deps card here: a blanket AC 'Must not bump any package across a major versio...

Shaping a deps card here: a blanket AC 'Must not bump any package across a major version' clashes with npm audit fix when a requested direct minor (e.g. eslint 10.17.0) itself requires a new transitive major; check `npm view <pkg>@<ver> dependencies` while shaping and scope the rule to direct dependencies.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-17, from FAC-90, approved in the Inbox.*

## When a card's requirements ask for a new package, the PM must also put it in the plan's...

When a card's requirements ask for a new package, the PM must also put it in the plan's dependency list: the pre-handoff DEP check bounced FAC-672 because that list was empty, although Requirement 2 named @vitest/coverage-v8, and a build run cannot fix that.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-23, from FAC-672, approved in the Inbox.*

## When a card's requirements ask for a new package, also list it with its version range i...

When a card's requirements ask for a new package, also list it with its version range in the plan's dependency list: the pre-handoff DEP check bounced FAC-650 because that list was empty although Requirement 2 named @vitest/coverage-v8.

Archived on 2026-12-27 from model-notes.md: joined.

*2026-12-23, from FAC-672, approved in the Inbox.*

## Symptom: in Git Bash on Windows, `git show origin/dev:path/file` (for example origin/de...

Symptom: in Git Bash on Windows, `git show origin/dev:path/file` (for example origin/dev:.github/scripts/x.sh) fails and the redirected copy is silently empty; an empty script then exits 0 and looks like a passing base version. Cause: Git Bash rewrites the argument into a Windows path ('origin\dev;path'). Fix: prefix the command with MSYS_NO_PATHCONV=1 when you extract a base-branch file, and check the copy's line count before comparing.

Archived on 2026-12-28 from failure-patterns.md: joined.

*2026-12-18, from FAC-434, FAC-1337, added to on 2026-12-27.*

## In Git Bash on Windows, git show origin/dev:.github/... fails because the shell rewrite...

In Git Bash on Windows, git show origin/dev:.github/... fails because the shell rewrites the argument as a Windows path. Piped into a file, it leaves an empty script that exits 0 and looks like a pass. Set MSYS_NO_PATHCONV=1 for that command and check that the file is not empty before comparing with the base (FAC-1337).

Archived on 2026-12-28 from failure-patterns.md: joined.

*2026-12-27, from FAC-1337.*

## Playwright's page.route does not see popup requests, redirect targets, or keepalive/sen...

Playwright's page.route does not see popup requests, redirect targets, or keepalive/sendBeacon requests sent on pagehide while the context closes. context.route fixes only the popup case, so a guard that must block every counted visit needs tests for redirects and page exit too.

Archived on 2026-12-28 from failure-patterns.md: joined.

*2026-12-27, from FAC-1332.*

## Symptom: a Playwright page.route guard that blocks or rewrites requests still lets some...

Symptom: a Playwright page.route guard that blocks or rewrites requests still lets some reach the server. Cause: page.route does not see popups, redirect targets or keepalive fetches and beacons sent on pagehide while the page closes; context.route only adds popups. Fix in Chromium: also enable Fetch on browser.newBrowserCDPSession() and apply the same rule in Fetch.requestPaused, and check that each leak test fails with the guard off (FAC-1332).

Archived on 2026-12-28 from failure-patterns.md: joined.

*2026-12-27, from FAC-1332.*

## In Git Bash with Git 2.48.1 (GNU grep 3.0), grep -P under LC_ALL=C or with no locale se...

In Git Bash with Git 2.48.1 (GNU grep 3.0), grep -P under LC_ALL=C or with no locale set stops with 'supports only unibyte and UTF-8 locales' (exit 2), while Ubuntu's grep 3.11 accepts it. With '|| true' behind it, the script goes on with empty output. CI runs only on Ubuntu and does not show this, so run node .github/scripts/check-live.test.mjs in Git Bash on the factory machine before handing off a change to check-site.sh. From Windows Python, start Git Bash by its full path, because plain 'bash' can open WSL instead. (FAC-1337)

Archived on 2026-12-28 from failure-patterns.md: joined.

*2026-12-27, from FAC-1337.*

## Symptom: check-site.sh page says a good page names no stylesheet in one Git Bash but pa...

Symptom: check-site.sh page says a good page names no stylesheet in one Git Bash but passes in another. Cause: QA saw GNU grep 3.0 in Git 2.48.1 refuse LC_ALL=C grep -P ('supports only unibyte and UTF-8 locales'), and '|| true' hid the error; the same command works with Git 2.56.1. Fix: avoid grep -P in scripts that must run in Git Bash, treat a grep exit code above 1 as an error, and note git --version beside every Git Bash result. (FAC-1337)

Archived on 2026-12-28 from failure-patterns.md: joined.

*2026-12-27, from FAC-1337.*

## Symptom: check-site.sh reports a good page as wrong in one Git Bash and passes in anoth...

Symptom: check-site.sh reports a good page as wrong in one Git Bash and passes in another. Cause: grep -P under LC_ALL=C stops with exit 2 in Git 2.48.1 ('supports only unibyte and UTF-8 locales'), and '|| true' hid the error. Fix: in .github/scripts use bash alone or plain grep, never grep -P, and treat a grep exit above 1 as a tool error, not as nothing found. A test can make grep fail without a stub file by setting the environment variable BASH_FUNC_grep%% to '() { return 2; }'.

Archived on 2026-12-28 from failure-patterns.md: joined.

*2026-12-27, from FAC-1337.*
