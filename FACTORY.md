# Directions for the factory's builders

Caden Dengel's portfolio site: a React (Vite) single page in `client/`, served from S3 behind
CloudFront at cadendengel.com, plus a small Cloudflare Worker visit counter (`infrastructure/counter-worker/`)
that a person deploys with wrangler. Every merge to `main` deploys the site (GitHub Actions "Deploy Vite
site to S3", the `deploy` job); no workflow deploys the Worker.

## Build and test

- `cd client`, `npm ci`, then `npm run lint`, `npm run build` and `npm test`. The tests are Vitest
  with jsdom in `client/src/App.test.jsx` (`npm test` runs `vitest run`).
- `npm test` needs no flag on Node 22 or 26, and `npm run test:coverage` also reports the coverage of
  `client/src`.
- Run it locally: `npm run dev -- --port <port> --strictPort` (under the factory, `FACTORY_PORT`),
  or `npm run build` and `npm run preview -- --port <port>` to see the production build.
- `resume/` is a package of its own (Node 22.13 or later) with the resume page `page.html` and its font.
  `node resume/build.mjs --stats FILE --out FILE [--page FILE]` fills the page's two `data-stat` numbers from
  a stats.json, such as `client/public/stats.json`, and prints the one-page PDF with the installed Chrome, or
  Edge on Windows (`RESUME_CHANNEL` names another). When a check fails it exits 1 and leaves the `--out` file
  as it was. With `--key` in place of `--out` it prints one line, a hash of the filled page and its font, and
  starts no browser. Its tests are `npm ci` and `npm test` in `resume/`.
- CI (the `test` job in `.github/workflows/ci.yml`) runs lint, build and `npm test` on every pull
  request, plus the CloudFront www-redirect and free-plan-check tests, the live check's test
  (`node .github/scripts/check-live.test.mjs`), the resume deploy script's test
  (`node .github/scripts/deploy-resume.test.mjs`), the browser check's tests (`npm ci` and `npm test` in
  `.github/live-check/`, after the client build; they start the installed Chrome, or Edge on Windows),
  the resume command's tests (`npm ci` and `npm test` in `resume/`) and the counter Worker's node tests
  (`npm test` in `infrastructure/counter-worker/`). It ends with
  `npm audit --omit=dev --audit-level=high` in `client/`, which fails the check when a package the site
  ships has a high or critical known flaw.

## Pre-push checks

`npm run lint`, `npm run build` and `npm test` (all from `client/`), then look at every section you changed in the browser at
390 px and 1280 px, in both the light and the dark theme. A red check never merges.

## Conventions

- Commits: conventional (`feat(scope): ...`, `fix(scope): ...`, `docs: ...`).
- Styling is plain CSS with variables for the two themes (`client/src/index.css`, `App.css`):
  every new color goes through the variables, so both themes work.
- Images and the resume PDF are files with fixed names, cached for an hour: a replaced file shows
  up after the deploy's CloudFront invalidation.
- The live resume PDF is made by the `deploy-resume` job after each site deploy, when `resume/page.html`, its
  font or one of the two rounded numbers changed. `client/public/img/Caden_Dengel_Resume.pdf` is only the
  fallback for when no PDF is live, so replacing that file does not change the live resume.
- A wording change in `resume/page.html` needs Caden's yes. It never comes by itself from the design doc.
- The copy is Caden's own voice: change wording only where the card asks.

## High-risk areas (a person reviews these)

- `.github/workflows/deploy.yml`: production deploys, the AWS role, the CloudFront invalidation.
- `.github/scripts/deploy-resume.sh`: uploads the live resume PDF with the same AWS role.
- `infrastructure/`: the counter Worker, the deploy role's IAM policy files (`infrastructure/github-actions/`)
  and the CloudFront runbooks.
- Never commit secrets or AWS credentials.
