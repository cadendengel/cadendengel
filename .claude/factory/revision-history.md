# Revision history

## 2026-12-16 · FAC-82 · round 0
**Found:** 'View My Work' landed the Projects heading 68 px below the sticky header (AC-1 allows about 24 px) at 1280 and 390 px.
**Root cause:** The scroll targeted the #projects section, whose 2.5rem top padding plus the h3's default 1em top margin (28 px) sit above the heading; the spec assumed only 1rem.
**Fix:** handleViewWorkClick now scrolls to '#projects h3' (falling back to #projects), so the heading lands flush under the header; smoothScrollTo is unchanged.

