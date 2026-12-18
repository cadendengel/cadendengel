# Revision history

## 2026-12-18 · FAC-441 · round 2
**Found:** an exact copy of www-redirect.js in a `FunctionCode: |` block under WwwRedirectFunction's Metadata let template.test.mjs pass while the deployed Properties.FunctionCode was changed (AC-6).
**Root cause:** the test took the first `FunctionCode: |` line in the file instead of the one at Resources > WwwRedirectFunction > Properties, so it checked whatever block came first.
**Fix:** template.test.mjs now walks Resources > WwwRedirectFunction > Properties > FunctionCode by indentation, requires each key exactly once there, rejects any Properties key that is not a plain known property, and self-checks that a Metadata decoy cannot hide a changed real block.

## 2026-12-18 · FAC-441 · round 1
**Found:** a non-breaking space in place of the 8th indent space of the FunctionCode block's first line passed template.test.mjs and cfn-lint, though the YAML-parsed code no longer equalled www-redirect.js (AC-6).
**Root cause:** the test measured indentation with JavaScript's \s (tabs, U+00A0, U+3000 included) and cut the smallest indent from every line, while YAML counts only plain spaces and takes a literal block's indent from its first non-blank line.
**Fix:** template.test.mjs counts only U+0020 as indent, takes the indent from the first non-blank line and ends the block at the first less-indented line, as YAML does; a sweep of 3,824 one-character edits to the block now all fail.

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
