# cadendengel

Caden Dengel's portfolio site at [cadendengel.com](https://cadendengel.com): a React + Vite single page served from S3 behind CloudFront, with a small Lambda visit-counter proxy.

- [client/](client/): the site. See [client/README.md](client/README.md) for local development.
- [infrastructure/](infrastructure/): the counter proxy SAM template and Lambda.
- [FACTORY.md](FACTORY.md): directions for builders.
- [QA.md](QA.md): testing guide.

## Uptime check

The [Uptime workflow](.github/workflows/uptime.yml) requests <https://cadendengel.com/> and <https://www.cadendengel.com/> every 10 minutes (scheduled runs come from `main`). Each URL is checked on its own with [.github/scripts/check-site.sh](.github/scripts/check-site.sh): redirects are followed, a 404, 403, 5xx or timeout is retried twice a minute apart, and the check fails when the final answer is not 200 or the page does not hold the site's title tag (`EXPECTED_TITLE` in the script). The workflow also reads the visit counter's read-only endpoint (`/api/counter/v1/cadendengel-portfolio/website-page-loads/`, never an `/up` route, so it does not increment the counter) with the `counter` check, which fails unless it answers 200 with a JSON object holding a numeric `value`. A failed scheduled run emails the repo owner (GitHub's default notification).

Run it by hand from the Actions tab (Uptime > Run workflow), with `gh workflow run uptime.yml`, or locally:

```
bash .github/scripts/check-site.sh https://cadendengel.com/
```

and for the counter's read-only endpoint:

```
bash .github/scripts/check-site.sh https://cadendengel.com/api/counter/v1/cadendengel-portfolio/website-page-loads/ counter
```

`EXPECTED_TITLE` must be updated in the same PR that changes the title tag in `client/index.html`.

© 2026 Caden Dengel. All Rights Reserved. See [client/README.md](client/README.md#license) for the full terms.
