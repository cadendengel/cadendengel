# Revision history

## 2026-12-16 · FAC-199 · round 1
**Found:** with site storage blocked and the system set to dark, /404.html rendered light (AC-4).
**Root cause:** the pre-paint script read localStorage and fell back to prefers-color-scheme inside one try, so a throwing storage read skipped the system fallback too.
**Fix:** read localStorage in its own try, then apply the saved theme or the system preference.
