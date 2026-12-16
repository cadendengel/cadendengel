# Directions for the factory's builders

Caden Dengel's portfolio site: a React (Vite) single page in `client/`, served from S3 behind
CloudFront at cadendengel.com, plus a small AWS Lambda counter proxy (`infrastructure/counter-proxy/`,
deployed with SAM). Every merge to `main` deploys both (GitHub Actions "Deploy Vite site to S3",
the `deploy` and `deploy-counter-proxy` jobs).

## Build and test

- `cd client`, `npm ci`, then `npm run lint` and `npm run build`. There are no unit tests.
- Run it locally: `npm run dev -- --port <port> --strictPort` (under the factory, `FACTORY_PORT`),
  or `npm run build` and `npm run preview -- --port <port>` to see the production build.
- CI ("test") lints and builds on every pull request.

## Pre-push checks

`npm run lint` and `npm run build`, then look at every section you changed in the browser at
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
