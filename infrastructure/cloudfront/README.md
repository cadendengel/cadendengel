# CloudFront: www redirect and 404 error responses

The CloudFront distribution is configured by hand in the AWS console and is not in any template, and nothing in this repo deploys it. This folder holds what Caden applies there:

- `www-redirect.js`: a CloudFront Function (runtime `cloudfront-js-2.0`, viewer request) that answers every `www.cadendengel.com` request with a 301 to `https://cadendengel.com`, keeping the path and query. Any other host passes through untouched.
- `www-redirect.test.mjs`: the Node test for it. CI runs it; locally: `node infrastructure/cloudfront/www-redirect.test.mjs`.

Two things are fixed by this: `www.cadendengel.com` currently serves a duplicate 200 of the site, and S3's 403 for a missing key reaches visitors as a bare error.

## Apply

1. **Wait for the 404 page.** The error responses point at `/404.html`, so it has to be live first. Check:
   `curl -sI https://cadendengel.com/404.html` must return `200`. If it does not, stop and wait for that change to be merged and deployed.
2. **Add the custom error responses** on distribution `EEFOQLPBESWP` (CloudFront console, the distribution, tab *Error pages*, *Create custom error response*). Add two:
   - HTTP error code `403`: response page path `/404.html`, HTTP response code `404`, error caching minimum TTL `10` seconds.
   - HTTP error code `404`: response page path `/404.html`, HTTP response code `404`, error caching minimum TTL `10` seconds.

   S3 answers 403 for a missing key when the caller lacks ListBucket, which is why both codes map to the same page.
3. **Create and publish the function.** CloudFront console, *Functions*, *Create function*:
   1. Name `cadendengel-www-redirect`, runtime `cloudfront-js-2.0`.
   2. Paste the whole content of `www-redirect.js` into the code editor and save.
   3. On the *Test* tab, run a viewer-request test with host `www.cadendengel.com`, URI `/x` and query `a=1`: the output must be a 301 with `location: https://cadendengel.com/x?a=1`. Then test with host `cadendengel.com`: the request must come back unchanged.
   4. On the *Publish* tab, choose *Publish function*.
4. **Associate it.** Open the distribution that lists `www.cadendengel.com` as an alternate domain name (it may be `EEFOQLPBESWP` or a second one: check the *General* tab). Under *Behaviors*, edit the default `(*)` behavior, and under *Function associations* set *Viewer request* to *CloudFront Functions* and `cadendengel-www-redirect`. Save and wait for the distribution status to return to *Deployed*.
5. **Check it** (after the status shows *Deployed*; an old cached error can take up to 10 seconds to clear):
   - `curl -sI https://cadendengel.com/robots.txt` and `curl -sI https://cadendengel.com/sitemap.xml` both return `200`.
   - `curl -sI https://cadendengel.com/no-such-page` returns `404` with `content-type: text/html`, and `curl -s https://cadendengel.com/no-such-page` shows the "Page not found" page.
   - `curl -sI 'https://www.cadendengel.com/x?a=1'` returns `301` with `location: https://cadendengel.com/x?a=1`.
   - `curl -sI https://cadendengel.com/` returns `200`, and https://cadendengel.com/ in a browser still loads with the visit counter.

## Custom error responses apply to every behavior

CloudFront custom error responses are distribution-wide, so they also cover `/api/counter/*`. When the counter Lambda answers 404 with its `Unknown counter` JSON, the visitor's browser receives the `/404.html` page with status 404 instead. `client/src/App.jsx` already treats any non-OK counter response (`response.ok` is false) as a failed request, so the page behaves as before; only the body of the error differs. A 403 from the origin is changed the same way.

## Undo

Each change can be undone on its own.

- **Function:** CloudFront console, the distribution, *Behaviors*, edit the default `(*)` behavior, clear the *Viewer request* function association, save and wait for *Deployed*. `www.cadendengel.com` then serves the site again as it did before. Afterwards the function can be deleted under *Functions* (it must have no association first).
- **Error responses:** CloudFront console, distribution `EEFOQLPBESWP`, tab *Error pages*, select the `403` and `404` entries and choose *Delete*. Missing keys then reach visitors as S3's own error again. An edge may keep serving a cached error page for up to the 10 second TTL.
- **Code:** revert the pull request that added this folder. That removes the files and the CI step only; it changes nothing in AWS.

## Later changes

After the import, a change to `infrastructure/cloudfront/` that is merged to `main` deploys by itself: the `deploy-cloudfront` job in `.github/workflows/deploy.yml` runs after the site deploy and updates stack `cadendengel-cloudfront` with `template.yaml`. It passes no parameter values, so every parameter keeps the value the stack already has.

- **Changing a parameter value** (for example `ManageSiteSettings`) is still a person's stack update, as in the runbook above. The job never changes a parameter.
- **Before the import** the stack does not exist, and the job only shows a warning that the import has not been run. It never creates the stack.
