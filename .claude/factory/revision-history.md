# Revision history

## 2026-12-22 · FAC-649 · round 1
**Found:** the rollback runbook's command for the good deploy's js (or css) name also listed files that deploy deleted, so the good and the bad name could both show (AC-6).
**Root cause:** the command searched the whole run log for asset names, and the step that prunes old assets logs them in `delete:` lines; it had only been tried on a deploy that deleted nothing.
**Fix:** infrastructure/ROLLBACK.md now takes only the lines that start with `dist/assets/` right after the timestamp, which only the Build step prints, and uses the same command for js and css; checked on real logs, including runs 50335890125 and 50048516810.

## 2026-12-18 · FAC-474 · round 0
**Found:** pre-handoff saw local card-474 at origin/dev (544523d) with none of the card's changes (AC-1 to AC-7).
**Root cause:** the card's five commits were pushed to origin/card-474 (7659ce2), but the worktree's local branch had been recreated at origin/dev, so the check read an empty diff.
**Fix:** fast-forwarded local card-474 to origin/card-474 and re-ran the checks: grep, policy Sids, trust policy blob, workflow validation, worker and redirect tests, lint, build and npm test all pass.

## 2026-12-18 · FAC-441 · round 3
**Found:** a decoy copy of the function inside a multi-line double-quoted Metadata string, with the real key written as `Properties: # deployed`, passed template.test.mjs and cfn-lint while the deployed FunctionCode was changed (AC-6).
**Root cause:** the test still found keys with exact-line regexes instead of reading the YAML, so any construct those regexes misread (a trailing comment, text inside a multi-line scalar) could point it at the wrong block; each round patched one such construct.
**Fix:** template.test.mjs now reads the whole template with a strict reader for the YAML subset the template uses and rejects everything else (multi-line quoted or plain values, anchors, aliases, merge and duplicate keys, tabs, stray indents, odd line breaks); it self-checks both decoys, and 4,500 random edits cross-checked against cfn-lint's decoder found none that pass with changed code.

## 2026-12-18 · FAC-441 · round 2
**Found:** an exact copy of www-redirect.js in a `FunctionCode: |` block under WwwRedirectFunction's Metadata let template.test.mjs pass while the deployed Properties.FunctionCode was changed (AC-6).
**Root cause:** the test took the first `FunctionCode: |` line in the file instead of the one at Resources > WwwRedirectFunction > Properties, so it checked whatever block came first.
**Fix:** template.test.mjs now walks Resources > WwwRedirectFunction > Properties > FunctionCode by indentation, requires each key exactly once there, rejects any Properties key that is not a plain known property, and self-checks that a Metadata decoy cannot hide a changed real block.

## 2026-12-18 · FAC-441 · round 1
**Found:** a non-breaking space in place of the 8th indent space of the FunctionCode block's first line passed template.test.mjs and cfn-lint, though the YAML-parsed code no longer equalled www-redirect.js (AC-6).
**Root cause:** the test measured indentation with JavaScript's \s (tabs, U+00A0, U+3000 included) and cut the smallest indent from every line, while YAML counts only plain spaces and takes a literal block's indent from its first non-blank line.
**Fix:** template.test.mjs counts only U+0020 as indent, takes the indent from the first non-blank line and ends the block at the first less-indented line, as YAML does; a sweep of 3,824 one-character edits to the block now all fail.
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