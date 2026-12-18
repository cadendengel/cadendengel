# Directions for the factory's builders

Caden Dengel's portfolio site: a React (Vite) single page in `client/`, served from S3 behind
CloudFront at cadendengel.com, plus a small AWS Lambda counter proxy (`infrastructure/counter-proxy/`,
deployed with SAM). Every merge to `main` deploys both (GitHub Actions "Deploy Vite site to S3",
the `deploy` and `deploy-counter-proxy` jobs).

## Build and test

- `cd client`, `npm ci`, then `npm run lint`, `npm run build` and `npm test`. The tests are Vitest
  with jsdom in `client/src/App.test.jsx` (`npm test` runs `vitest run`).
- On Node 25 or later (Node 26 included) a plain `npm test` fails every test, because Node's built-in
  Web Storage global replaces jsdom's `localStorage`. Run it with
  `NODE_OPTIONS=--no-experimental-webstorage`: in bash
  `NODE_OPTIONS=--no-experimental-webstorage npm test`, in PowerShell
  `$env:NODE_OPTIONS='--no-experimental-webstorage'; npm test`. CI uses Node 22 and needs no flag.
- Run it locally: `npm run dev -- --port <port> --strictPort` (under the factory, `FACTORY_PORT`),
  or `npm run build` and `npm run preview -- --port <port>` to see the production build.
- CI (the `test` job in `.github/workflows/ci.yml`) runs lint, build and `npm test` on every pull
  request, plus the counter proxy's `node --check` and node tests and the CloudFront www-redirect test.

## Pre-push checks

`npm run lint`, `npm run build` and `npm test` (all from `client/`), then look at every section you changed in the browser at
390 px and 1280 px, in both the light and the dark theme. A red check never merges.

## Conventions

- Commits: conventional (`feat(scope): ...`, `fix(scope): ...`, `docs: ...`).
- Styling is plain CSS with variables for the two themes (`client/src/index.css`, `App.css`):
  every new color goes through the variables, so both themes work.
- Images and the resume PDF are files with fixed names, cached for an hour: a replaced file shows
  up after the deploy's CloudFront invalidation.
- The copy is Caden's own voice: change wording only where the card asks.

## High-risk areas (a person reviews these)

- `.github/workflows/deploy.yml`: production deploys, the AWS role, the CloudFront invalidation.
- `infrastructure/`: the Lambda, its IAM policy and template.
- Never commit secrets or AWS credentials.
