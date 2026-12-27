# Model notes

How runs go wrong on this project despite the docs, and what prevents it. Kept by the factory: entries are approved by a person in the Inbox.

## In cadendengel, a CI step seemingly deleted in a two-dot diff against origin/dev can me...

In cadendengel, a CI step seemingly deleted in a two-dot diff against origin/dev can mean the card branch is behind dev; check git merge-base --is-ancestor and simulate with git merge-tree --write-tree HEAD origin/dev before calling it a violation.

*2026-12-17, from FAC-200, approved in the Inbox.*

## When writing grep-based 'no reference remains' criteria, search for the full host (e.g....

When writing grep-based 'no reference remains' criteria, search for the full host (e.g. 'counterapi\.dev'), not a bare substring: in cadendengel, 'counterapi' also matches the local variable counterApiBase in client/src/App.jsx, which another criterion protects, so the two criteria conflicted.

*2026-12-17, from FAC-77, approved in the Inbox.*

## The only paths that need a person here are .github/workflows/deploy.yml and infrastruct...

The only paths that need a person here are .github/workflows/deploy.yml and infrastructure/ (FACTORY.md); a criterion fix on a CSS-only card under client/ is the PM's to decide, not a reason to ask a person. Grep-count criteria on App.css should anchor at the start of a line (^selector {), because responsive overrides inside @media blocks repeat the selector.

*2026-12-17, from FAC-204, approved in the Inbox.*

## A path like client/ in a decision is not a high-risk action: when a criterion's 'Must n...

A path like client/ in a decision is not a high-risk action: when a criterion's 'Must not' contradicts a version the card itself asks for (e.g. a transitive major bump forced by a requested minor), the PM rewrites the criterion instead of handing it to a person.

*2026-12-17, from FAC-90, approved in the Inbox.*

## curl --retry-all-errors does not make 4xx answers retryable unless --fail is also set;...

curl --retry-all-errors does not make 4xx answers retryable unless --fail is also set; test retry claims against a local server that answers e.g. 403 then 200 and count the requests, rather than reading the flags.

*2026-12-17, from FAC-254, approved in the Inbox.*

## document.fonts.check('700 16px Inter') returns true even when no Inter font face exists...

document.fonts.check('700 16px Inter') returns true even when no Inter font face exists (it was true on the CSP-blocked origin/dev build), so it cannot prove Inter loaded; check [...document.fonts].filter(f => f.family === 'Inter') has status 'loaded' instead.

*2026-12-18, from FAC-328, approved in the Inbox.*

## In cadendengel QA runs, the host guard blocks any Bash command whose text contains the...

In cadendengel QA runs, the host guard blocks any Bash command whose text contains the site's production domain, including matrix.py set-many evidence strings; describe the origin header value indirectly (e.g. 'the wrangler.toml ALLOWED_ORIGIN var') instead of writing the URL.

*2026-12-18, from FAC-472, approved in the Inbox.*

## When a later dev change deletes the files a card edits, QA can't fix that by sending re...

When a later dev change deletes the files a card edits, QA can't fix that by sending revisions; the card's scope is in question. Record a client-decision BLOCKED gap and leave the verdict unrecorded so the PM can close or supersede the card.

*2026-12-20, from FAC-471, approved in the Inbox.*

## The factory's plan checker flags any angle-bracket token in plan fields or requirement...

The factory's plan checker flags any angle-bracket token in plan fields or requirement text (such as <url>, <lastmod>, <title>, <tmpfile>, a noscript or link tag) as placeholder text, one at a time, even inside a literal HTML string. Before submitting, grep the plan for '<[a-zA-Z/][^<>]*>', describe HTML/XML elements in words (a url entry whose loc element is ...) instead of writing the tags, and use shell variables like $url in plan files.

*2026-12-17, from FAC-76, FAC-85, FAC-254, added to on 2026-12-27.*


## A grep for a CSS property such as `color:` or `color: *var(--x)` also matches `border-c...

A grep for a CSS property such as `color:` or `color: *var(--x)` also matches `border-color`, `border-bottom-color` and `background-color`; the unanchored pattern blocked card #74. In acceptance criteria, anchor it, for example `(^|[^-])color:`, so it only hits the color property. When a card's grep check conflicts with its keep-unchanged list, report it as a spec conflict instead of changing CSS to get past the grep. Also, 'client/' is not on the high-risk list: only .github/workflows/deploy.yml and infrastructure/ are, so a criterion fix in client CSS does not need a person.

*2026-12-17, from FAC-74, added to on 2026-12-27.*


## When shaping a dependency-bump card, a blanket rule such as 'Must not bump any package...

When shaping a dependency-bump card, a blanket rule such as 'Must not bump any package across a major version' clashes with npm audit fix when a requested direct minor itself requires a new transitive major (for example, eslint 10.17.0 pulls minimatch 11), and the build run stops on it. While shaping, run `npm view <pkg>@<target> dependencies` for each target version and look for transitive majors; then scope the rule to direct dependencies only or list the forced transitive majors.

*2026-12-17, from FAC-90, added to on 2026-12-27.*


## When a card's requirements ask for a new package, the PM must also list it with its ver...

When a card's requirements ask for a new package, the PM must also list it with its version range in the plan's dependency list: the pre-handoff DEP check bounced FAC-672 and FAC-650 because that list was empty, although Requirement 2 named @vitest/coverage-v8, and a build run cannot fix that.

*2026-12-23, from FAC-672, added to on 2026-12-27.*
