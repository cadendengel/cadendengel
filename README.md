# cadendengel

Caden Dengel's portfolio site at [cadendengel.com](https://cadendengel.com): a React + Vite single page served from S3 behind CloudFront, with a small Cloudflare Worker visit counter.

- [client/](client/): the site. See [client/README.md](client/README.md) for local development.
- [infrastructure/](infrastructure/): the counter Worker (`counter-worker/`, with its switch-over runbook) that CloudFront routes `/api/counter/*` to, and the deploy role's IAM policy files (`github-actions/`).
- [infrastructure/budget/](infrastructure/budget/): the $0.01 monthly AWS cost budget template (email alerts) and its deploy runbook.
- [FACTORY.md](FACTORY.md): directions for builders.
- [QA.md](QA.md): testing guide.

## Uptime check

The [Uptime workflow](.github/workflows/uptime.yml) requests <https://cadendengel.com/> and <https://www.cadendengel.com/> every 10 minutes (scheduled runs come from `main`). Each URL is checked on its own with [.github/scripts/check-site.sh](.github/scripts/check-site.sh): redirects are followed, a 404, 403, 5xx or timeout is retried twice a minute apart, and the check fails when the final answer is not 200 or the page does not hold the site's title tag (`EXPECTED_TITLE` in the script). A failed scheduled run emails the repo owner (GitHub's default notification).

Run it by hand from the Actions tab (Uptime > Run workflow), with `gh workflow run uptime.yml`, or locally:

```
bash .github/scripts/check-site.sh https://cadendengel.com/
```

`EXPECTED_TITLE` must be updated in the same PR that changes the title tag in `client/index.html`.

© 2026 Caden Dengel. All Rights Reserved. See [client/README.md](client/README.md#license) for the full terms.
