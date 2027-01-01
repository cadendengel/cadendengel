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


## Symptom: a playwright-core script that blocks or rewrites requests still lets a page's...

Symptom: a playwright-core script that blocks or rewrites requests still lets a page's speculation rules (prefetch, prerender) reach the server in Chrome. Cause: Chrome sends them itself, outside page.route, a browser-level CDP Fetch.enable, Network.setBlockedURLs and Page.setPrerenderingAllowed, and the --disable-features and --disable-blink-features values tried did not stop them. Fix: write {"net":{"network_prediction_options":2}} to Default/Preferences in a new profile folder, start it with chromium.launchPersistentContext, and open contexts from context.browser(). Test it with channel chrome: Edge on the factory PC sends no such requests, so a test there passes without the fix (FAC-1332).

*2026-12-27, from FAC-1332.*

## Symptom: a WebSocket to the counter's /up address reaches the server past page.route an...

Symptom: a WebSocket to the counter's /up address reaches the server past page.route and the browser-level CDP Fetch.enable session in .github/live-check (Chrome and Edge, pages, popups and workers). Cause: neither sees the WebSocket handshake, which is a plain GET. Fix: start the browser with --proxy-server=http=direct://;https=direct://;socks=socks5://127.0.0.1:9 and --proxy-bypass-list=<-loopback>, which sends only ws: and wss: to a dead proxy (FAC-1332).

*2026-12-27, from FAC-1332.*

## Running npm i in a new folder under %TEMP% on the factory machine installs into %TEMP%...

Running npm i in a new folder under %TEMP% on the factory machine installs into %TEMP% itself, because %TEMP% has its own package.json (playwright-core is already listed there). Run npm init -y in the new folder first, or load playwright-core from %TEMP%/node_modules.

*2026-12-27, from FAC-1365.*

## Symptom: a card waiting for approval records a commit in its memory, but the next run's...

Symptom: a card waiting for approval records a commit in its memory, but the next run's card branch is fresh from origin/dev and the commit does not exist. Cause: unpushed card commits are not carried to the next run's machine or worktree. Fix: before reusing earlier work, run git cat-file -t <sha>; if it is missing, rebuild it, commit, and say in the result that the file differs from the earlier one.

*2026-12-27, from FAC-1340.*

## Running two browser scripts at the same time against client/ makes pop-up focus checks...

Running two browser scripts at the same time against client/ makes pop-up focus checks fail falsely, because focus is restored through requestAnimationFrame. Run focus checks alone and wait for document.activeElement with waitForFunction instead of a fixed short wait. Full-page homepage screenshots can also differ once between two loads of the same build, so repeat a mismatch with dev against dev as the control.

*2026-12-27, from FAC-1376.*

## Symptom: a .github/live-check test fails with page.goto net::ERR_UNSAFE_PORT (seen 2026...

Symptom: a .github/live-check test fails with page.goto net::ERR_UNSAFE_PORT (seen 2026-12-27, ports 6666 and 6667, styles.test.mjs). Cause: startStub in testing/site.mjs uses listen(0), and Windows can hand out a port the browser blocks. Fix: rerun that test alone with --test-name-pattern; it is not a regression.

*2026-12-27, from FAC-1378.*

## Symptom: a card's memory says a newer file was committed on the branch, but the branch...

Symptom: a card's memory says a newer file was committed on the branch, but the branch holds an older one (FAC-1340: the rejected first clip, while the named commits did not exist in the repo). Cause: not established. Fix: before asking for approval or reporting built, check the named commit with git cat-file -t and open the committed file itself.

*2026-12-27, from FAC-1340.*

## Symptom: in Git Bash on Windows, `git show origin/dev:path/file` (for example origin/de...

Symptom: in Git Bash on Windows, `git show origin/dev:path/file` (for example origin/dev:.github/scripts/x.sh) fails and the redirected or piped copy is silently empty; an empty script then exits 0 and looks like a passing base version. Cause: Git Bash rewrites the argument into a Windows path ('origin\dev;path'). Fix: prefix the command with MSYS_NO_PATHCONV=1 when you extract a base-branch file, and check that the copy is not empty (its line count) before comparing with the base.

*2026-12-18, from FAC-434, FAC-1337, added to on 2026-12-28.*


## Symptom: a Playwright page.route guard that blocks or rewrites requests still lets some...

Symptom: a Playwright page.route guard that blocks or rewrites requests still lets some reach the server. Cause: page.route does not see popup requests, redirect targets, or keepalive fetches and sendBeacon requests sent on pagehide while the page or context closes; context.route fixes only the popup case. Fix in Chromium: also enable Fetch on browser.newBrowserCDPSession() and apply the same rule in Fetch.requestPaused. A guard that must block every counted visit needs tests for redirects and page exit too, not only popups; check that each leak test fails with the guard off (FAC-1332).

*2026-12-27, from FAC-1332, added to on 2026-12-28.*


## Symptom: check-site.sh reports a good page as wrong (page says it names no stylesheet)...

Symptom: check-site.sh reports a good page as wrong (page says it names no stylesheet) in one Git Bash and passes in another. Cause: in Git Bash with Git 2.48.1 (GNU grep 3.0), grep -P under LC_ALL=C or with no locale set stops with 'supports only unibyte and UTF-8 locales' (exit 2), and '|| true' behind it hides the error, so the script goes on with empty output. The same command works with Git 2.56.1 and with Ubuntu's grep 3.11; CI runs only on Ubuntu and does not show this. Fix: in .github/scripts and any script that must run in Git Bash, use bash alone or plain grep, never grep -P, and treat a grep exit code above 1 as a tool error, not as nothing found. Before handing off a change to check-site.sh, run node .github/scripts/check-live.test.mjs in Git Bash on the factory machine, and note git --version beside every Git Bash result. From Windows Python, start Git Bash by its full path, because plain 'bash' can open WSL instead. A test can make grep fail without a stub file by setting the environment variable BASH_FUNC_grep%% to '() { return 2; }'. (FAC-1337)

*2026-12-27, from FAC-1337, added to on 2026-12-28.*

## Symptom: a project clip starts in the pop-up but freezes for good after 3 to 11 s in in...

Symptom: a project clip starts in the pop-up but freezes for good after 3 to 11 s in installed Edge (currentTime stops, readyState 2, paused false), while the card plays it fine. Seen with a 1600x800 H.264 level 5.0 file; level 4.0 files only stutter. The blur behind the pop-up (backdrop-filter in App.css) slows playback, and switching it off cured it. Check a clip's level with ffprobe, and leave the pop-up open for 30 s while watching currentTime. Set reducedMotion to 'no-preference' in Playwright, because the factory PC reports reduced motion and the clip then never starts. (FAC-1340)

*2026-12-28, from FAC-1340.*

## Symptom: a project clip stops for good in the pop-up in Edge while its button says it i...

Symptom: a project clip stops for good in the pop-up in Edge while its button says it is playing (FAC-1340). Likely cause: x264 veryslow without a level limit wrote H.264 level 5.0 with 16 reference frames at 1600x800. Fix: encode clips with -profile:v high -level:v 4.0 -refs 4, two-pass at about 1030 kb/s for 15 s to stay under 2 MB, and check the level and max_num_ref_frames with ffmpeg -bsf:v trace_headers.

*2026-12-28, from FAC-1340.*

## Symptom: a clip or picture waiting for a person's approval on whether its content may b...

Symptom: a clip or picture waiting for a person's approval on whether its content may be public is already public. Cause: the factory pushes the card branch and opens a pull request in the public repo cadendengel/cadendengel when a build stops as blocked (FAC-1345: the first Haystack clip in b80d069, PR #111). Fix: when an approval is about private content, do not commit the file before the yes; leave it in a local folder outside the repo and name its path and SHA-256 in the blocker.

*2026-12-28, from FAC-1345.*

## A 1600x800 project clip encoded by libx264 at H.264 level 5.0 (ref=16, as -preset verys...

A 1600x800 project clip encoded by libx264 at H.264 level 5.0 (ref=16, as -preset veryslow gives) freezes for good in the project pop-up in installed Edge and Chrome on DESKTOP-M6KG2F8, while the card plays it and Playwright's own browser shows no fault. The same pictures with -level 4.0 -refs 4 keep playing. Check every new clip's level with ffprobe (it must say 40), and watch the pop-up for 30 s in installed Edge with requestVideoFrameCallback. (FAC-1345, same as FAC-1340)

*2026-12-28, from FAC-1345.*

## Symptom: a project clip plays on its card but stops for good after a few seconds in the...

Symptom: a project clip plays on its card but stops for good after a few seconds in the pop-up in installed Edge and Chrome, while its button still says it is playing. Cause: the file was encoded at H.264 level 5.0; the exact browser fault is not established. Fix: encode clips with libx264 -level 4.0 -refs 4, check the level with ffprobe, and watch the pop-up for 30 seconds with requestVideoFrameCallback in a visible browser window (FAC-1345).

*2026-12-28, from FAC-1345.*

## Rewriting and force-pushing a branch does not make a pushed file private in this public...

Rewriting and force-pushing a branch does not make a pushed file private in this public repo: the old commit still opens on GitHub without signing in, and the pull request page still links to the replaced head commit. Get approval for a clip or picture before it is first pushed; after that only GitHub support can remove it. (FAC-1345)

*2026-12-28, from FAC-1345.*

## Symptom: private content removed from a card branch by a force-push still opens on GitH...

Symptom: private content removed from a card branch by a force-push still opens on GitHub without signing in, by the old commit's address and its raw file addresses (FAC-1345). Cause: GitHub keeps replaced commits, and a pull request can still link to them; no commit or force-push clears that. Fix: in this public repo, get a person's yes on pictures and clips from local files before the first push; if something private was pushed, the repo's owner has to ask GitHub support to remove the full commit ids and clear the pull request's cached views, so report blocked at once.

*2026-12-28, from FAC-1345.*

## Symptom: a section that did not change differs from its approved screenshot by about 70...

Symptom: a section that did not change differs from its approved screenshot by about 70,000 pixel values at 1280 px after merging dev (text 1 px higher, background gradient shifted). Cause: content above it changed height, so the section starts at another fraction of a pixel and text rounds differently. Fix: build the approved commit beside the branch, check that it still reproduces the approved screenshot, and compare element positions relative to the section and computed styles between the two builds. (FAC-636)

*2026-12-28, from FAC-636.*

## Symptom: a search of git log -p or git diff for words that may only be in the resume PD...

Symptom: a search of git log -p or git diff for words that may only be in the resume PDF finds matches, although no text file has them. Cause: Git for Windows on the factory PC converts PDFs to text in diffs (textconv), so the PDF's own text shows up as added lines. Fix: add --no-textconv to git log -p and git diff in such searches. (FAC-1427)

*2026-12-28, from FAC-1427.*

## Symptom: a .github/live-check test that counts screenshots finds one too few when sever...

Symptom: a .github/live-check test that counts screenshots finds one too few when several test files run at once (seen in adblock.test.mjs, 3 instead of 4). Likely cause: under load the browser sometimes answers page.screenshot with 'Protocol error (Page.captureScreenshot): Unable to capture screenshot'; origin/dev's check.mjs did so in 2 of 88 screenshots on 2026-12-29. Fix: rerun that test alone and look for a 'No screenshot of' line before treating it as a regression. (FAC-1471)

*2026-12-29, from FAC-1471.*

## Symptom: a .github/live-check test fails in CI with a passing-load count one short (7 !...

Symptom: a .github/live-check test fails in CI with a passing-load count one short (7 !== 8), and the output shows 'measuring the page took over 75 s' plus a screenshot timeout for one load. Likely cause: headless Chrome stalled on the runner (not established); the same test passed locally in 8 s against 117 s in CI. The CI log tail does not name the failing test: use gh run view <id> --log and search for 'not ok'. (FAC-1667)

*2026-12-31, from FAC-1667.*

## Symptom: a .github/live-check test fails in CI with one load reporting 'measuring the p...

Symptom: a .github/live-check test fails in CI with one load reporting 'measuring the page took over 75 s' and then 'No screenshot of ... Timeout 30000ms', while it passes locally (seen 2026-12-31 in projects-page.test.mjs, 'a dead link on the projects page fails with its address'). Cause: not established; the test runs check.mjs with one try, so a single stalled load fails it. Fix: none in the card's code if the card does not touch live-check or the projects page; re-run the failed CI job. (FAC-1667)

*2027-01-01, from FAC-1667.*
