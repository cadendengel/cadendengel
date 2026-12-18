# Revision history

## 2026-12-18 · FAC-434 · round 1
**Found:** the counter check passed 200 bodies whose JSON value is null, a string or not JSON at all ({"value":5,"value":null}, {oops,"value":3}, a value split by CR/LF), contrary to AC-2.
**Root cause:** the check took the first "value":digits it found after other members and ignored what followed, and it removed line breaks before matching; a regex that partly mimics JSON parsing accepts padded bodies that JSON.parse reads differently.
**Fix:** the body must now be exactly the proxy's answer, one object {"value":N} with N an unquoted non-negative integer and only whitespace between tokens, matched whole (anchored at both ends) without removing line breaks.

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
