# Directions for QA

## Where to test

In the QA checkout: `cd client`, `npm ci`, then `npm run dev -- --port $FACTORY_PORT --strictPort`
in the background (by hand, any free port), and open it in the browser. To check the production
build, `npm run build` and `npm run preview -- --port $FACTORY_PORT --strictPort`. Stop the server
when you are done.

- Check every changed section at 390 px (phone), 360 px (small phone) and 1280 px (desktop), in
  the light and the dark theme (the theme toggle; the choice is kept in localStorage, so clear it
  for a fresh visit).
- Locally (dev and preview) the visit counter is served by a stub in `client/vite.config.js` that
  always returns 0 and makes no network call. Production is a Cloudflare Worker + D1 behind CloudFront
  and is never called from QA. To test the failure path, block requests to `/api/counter` in the
  browser's DevTools and reload.
- Links: open each changed link and check where it goes; never submit a form or send an email.

## Tests

`npm run lint`, `npm run build` and `npm test` must pass.

## Never

Production (S3, CloudFront, the counter Worker, the AWS and Cloudflare accounts) is never touched from QA.
