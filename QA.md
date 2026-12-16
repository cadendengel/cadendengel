# Directions for QA

## Where to test

In the QA checkout: `cd client`, `npm ci`, then `npm run dev -- --port $FACTORY_PORT --strictPort`
in the background (by hand, any free port), and open it in the browser. To check the production
build, `npm run build` and `npm run preview -- --port $FACTORY_PORT --strictPort`. Stop the server
when you are done.

- Check every changed section at 390 px (phone), 360 px (small phone) and 1280 px (desktop), in
  the light and the dark theme (the theme toggle; the choice is kept in localStorage, so clear it
  for a fresh visit).
- The visit counter calls the deployed Lambda: locally it may fail or count; never call it in a
  loop, and test the page with it failing.
- Links: open each changed link and check where it goes; never submit a form or send an email.

## Tests

`npm run lint` and `npm run build` must pass.

## Never

Production (S3, CloudFront, the Lambda, the AWS account) is never touched from QA.
