# CloudFront: import runbook for cadendengel-cloudfront

The CloudFront distribution `EEFOQLPBESWP` (cadendengel.com) is defined in
`infrastructure/cloudfront/template.yaml`, as stack `cadendengel-cloudfront` in `us-east-2`. This
runbook imports the live distribution into that stack once, checks that the template matches it, and
then switches on the custom error pages, the www redirect and the security headers.

A person with admin rights in account 271995868497 runs every command in it with their own
credentials. No factory session or CI job runs the import: the GitHub Actions deploy role can only
invalidate CloudFront, and nothing in `.github/workflows/` touches this stack. Once the deploy job
for this stack exists, later changes to the template will deploy through the workflow.

What the template holds:

- `SiteDistribution` (`AWS::CloudFront::Distribution`, `DeletionPolicy: Retain`): the distribution itself.
- `WwwRedirectFunction` (function `cadendengel-www-to-apex`): a CloudFront Function (runtime
  `cloudfront-js-2.0`, viewer request) that answers every `www.cadendengel.com` request with a 301 to
  `https://cadendengel.com`, keeping the path and query. Other hosts pass through untouched. Its code
  is a copy of `www-redirect.js`, the tested source (`www-redirect.test.mjs`, run by CI; locally:
  `node infrastructure/cloudfront/www-redirect.test.mjs`); `template.test.mjs` fails CI if the two differ.
- `SecurityHeadersPolicy` (response headers policy `cadendengel-site-headers`): the managed
  `SecurityHeadersPolicy` values plus a Content-Security-Policy. See
  `infrastructure/security-headers/README.md` for the local preview and the rule for CSP changes.
- The custom error responses (403 and 404 to `/404.html`, answered as 404, cached 10 seconds).

The switch `ManageSiteSettings` decides what is managed. With `false` the template describes the
distribution as it is today and adds nothing; with `true` it adds the error responses, the function
association, the headers policy on both cache behaviors, and the two resources behind them.

The plan: import with `false` (no change to the distribution), pass the drift gate, then update with
`true` through a reviewed change set, check, and only then clean up.

Two things are fixed by the settings step: `www.cadendengel.com` currently serves a duplicate 200 of
the site, and S3's 403 for a missing key reaches visitors as a bare error.

## Before you start

The error responses, the www redirect and the headers all depend on files the site has to serve
first. Do not go on until all of these are live:

1. **The 404 page.** The error responses point at `/404.html`:
   `curl -sI https://cadendengel.com/404.html` must return `200`. If it does not, stop and wait for
   that change to be merged and deployed.
2. **`theme-init.js`, `404.css` and `font-loader.js`.** The Content-Security-Policy allows no inline
   script or handler. Before these are deployed, the live home page still turns the Inter font on with
   an inline `onload` handler (the CSP would block it, so Inter would not load) and the 404 page
   still has an inline script and style (it would lose its theme and all its styling). Check that
   `curl -sI https://cadendengel.com/theme-init.js`, `https://cadendengel.com/404.css` and
   `https://cadendengel.com/font-loader.js` each return `200`, and that the home page source loads
   `/font-loader.js` and `/theme-init.js` instead of carrying inline scripts. The deploy that removed
   the inline theme script from `index.html` must have finished: with the policy attached before it,
   the live page would load its old inline script and the CSP would block it.

To see locally what the headers will do before any of this, see
`infrastructure/security-headers/README.md`.

## Export the live config

```sh
aws cloudfront get-distribution-config --id EEFOQLPBESWP > export.json
```

Keep `export.json` outside the repo (for example in a scratch folder). Every field below is under
`DistributionConfig` in that file.

| Template parameter | Field of the export it comes from |
| --- | --- |
| `ManageSiteSettings` | Not in the export. `false` for the import, `true` in the settings step. |
| `Aliases` | `Aliases.Items`, as one comma-separated value |
| `AcmCertificateArn` | `ViewerCertificate.ACMCertificateArn` |
| `SiteOriginId` | `Origins.Items[].Id` of the S3 site origin, the one `DefaultCacheBehavior.TargetOriginId` names |
| `SiteOriginDomainName` | `Origins.Items[].DomainName` of the S3 site origin |
| `SiteOriginAccessControlId` | `Origins.Items[].OriginAccessControlId` of the S3 site origin (empty if empty) |
| `SiteOriginAccessIdentity` | `Origins.Items[].S3OriginConfig.OriginAccessIdentity` of the S3 site origin, copied whole (empty if empty) |
| `SiteCachePolicyId` | `DefaultCacheBehavior.CachePolicyId` |
| `CounterApiOriginId` | `Origins.Items[].Id` of the counter API origin, the one the `/api/counter/*` entry of `CacheBehaviors.Items` names as `TargetOriginId` |
| `CounterApiOriginDomainName` | `Origins.Items[].DomainName` of the counter API origin |
| `CounterCachePolicyId` | `CacheBehaviors.Items[].CachePolicyId` of the `/api/counter/*` behavior |
| `CounterOriginRequestPolicyId` | `CacheBehaviors.Items[].OriginRequestPolicyId` of the `/api/counter/*` behavior (empty if empty) |
| `PriceClass` | `PriceClass` |

Then compare the export with the template before going on:

- **www.** If `www.cadendengel.com` is not among the `Aliases`, the redirect function has no effect
  on this distribution (www is on another distribution, or on none). Stop and raise a card; this
  runbook does not manage a second distribution.
- **Fixed values.** The template fixes everything the table does not cover. If any of these differs
  in the export, the template has to be corrected in a pull request before you import: `Enabled`
  true; `DefaultRootObject` `index.html`; `HttpVersion` `http2`; `IPV6Enabled` true;
  `ViewerCertificate.SslSupportMethod` `sni-only` and `MinimumProtocolVersion` `TLSv1.2_2021`; exactly
  two origins (the S3 site origin, and the counter API origin as a custom origin with
  `OriginProtocolPolicy` `https-only` and `OriginSSLProtocols` `TLSv1.2`); exactly one cache behavior
  besides the default, `/api/counter/*`; on the default behavior `ViewerProtocolPolicy`
  `redirect-to-https`, `Compress` true, `AllowedMethods` and `CachedMethods` both GET and HEAD; on
  `/api/counter/*` the same except `AllowedMethods` GET, HEAD and OPTIONS; and nothing else set
  (no `Comment`, `Logging`, `WebACLId`, `Restrictions`, origin path, custom origin headers or origin
  shield).
- **Hand-made settings.** `CustomErrorResponses`, `FunctionAssociations` and `ResponseHeadersPolicyId`
  must be empty in the export. With `ManageSiteSettings` `false` the template has none of them, so
  anything set by hand shows up as drift at the gate below. If they are set, stop and raise a card.

## Import (no change to the distribution)

Write the parameter file, outside the repo, as `params.json`. It lists every template parameter, with
the values from the export (use `""` for a parameter whose export value is empty):

```json
[
  {"ParameterKey": "ManageSiteSettings", "ParameterValue": "false"},
  {"ParameterKey": "Aliases", "ParameterValue": "ALIAS_1,ALIAS_2"},
  {"ParameterKey": "AcmCertificateArn", "ParameterValue": "FROM_EXPORT"},
  {"ParameterKey": "SiteOriginId", "ParameterValue": "FROM_EXPORT"},
  {"ParameterKey": "SiteOriginDomainName", "ParameterValue": "FROM_EXPORT"},
  {"ParameterKey": "SiteOriginAccessControlId", "ParameterValue": "FROM_EXPORT_OR_EMPTY"},
  {"ParameterKey": "SiteOriginAccessIdentity", "ParameterValue": "FROM_EXPORT_OR_EMPTY"},
  {"ParameterKey": "SiteCachePolicyId", "ParameterValue": "FROM_EXPORT"},
  {"ParameterKey": "CounterApiOriginId", "ParameterValue": "FROM_EXPORT"},
  {"ParameterKey": "CounterApiOriginDomainName", "ParameterValue": "FROM_EXPORT"},
  {"ParameterKey": "CounterCachePolicyId", "ParameterValue": "FROM_EXPORT"},
  {"ParameterKey": "CounterOriginRequestPolicyId", "ParameterValue": "FROM_EXPORT_OR_EMPTY"},
  {"ParameterKey": "PriceClass", "ParameterValue": "FROM_EXPORT"}
]
```

Create the import change set. This creates the stack `cadendengel-cloudfront` in the state
`REVIEW_IN_PROGRESS`; nothing exists in AWS beyond that until you execute it:

```sh
aws cloudformation create-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name import-site-distribution --change-set-type IMPORT --template-body file://infrastructure/cloudfront/template.yaml --resources-to-import "ResourceType=AWS::CloudFront::Distribution,LogicalResourceId=SiteDistribution,ResourceIdentifier={Id=EEFOQLPBESWP}" --parameters file://params.json
aws cloudformation wait change-set-create-complete --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name import-site-distribution
aws cloudformation describe-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name import-site-distribution
```

The change set must list **exactly one** change: action `Import`, logical ID `SiteDistribution`,
type `AWS::CloudFront::Distribution`. Anything else (another resource, another action) means the
parameters are wrong or `ManageSiteSettings` is not `false`: stop, delete the change set and the empty
stack (`aws cloudformation delete-stack --stack-name cadendengel-cloudfront --region us-east-2`), and
fix `params.json`. An import change set never changes the distribution; it only adopts it.

Then execute it and wait:

```sh
aws cloudformation execute-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name import-site-distribution
aws cloudformation wait stack-import-complete --stack-name cadendengel-cloudfront --region us-east-2
```

The stack is now `IMPORT_COMPLETE`.

## Drift check (gate)

The import only records that the template and the live distribution are the same object. Drift
detection is what proves their settings are the same.

```sh
aws cloudformation detect-stack-drift --stack-name cadendengel-cloudfront --region us-east-2
aws cloudformation describe-stack-drift-detection-status --region us-east-2 --stack-drift-detection-id DETECTION_ID
aws cloudformation describe-stack-resource-drifts --stack-name cadendengel-cloudfront --region us-east-2
```

`DETECTION_ID` is the `StackDriftDetectionId` that `detect-stack-drift` prints. Repeat the second
command until `DetectionStatus` is `DETECTION_COMPLETE`, then read the third.

`SiteDistribution` must be `IN_SYNC` before you go on.

If it is `MODIFIED`, the output lists `PropertyDifferences`: each entry names the property path, the
template's expected value and the live value. Fix the template or the parameters in a pull request,
merge it, and apply the fix with an UPDATE change set with `ManageSiteSettings` `false` (the same
command as in the settings section, with `false`), reviewed with `--include-property-values`: it must
show no change to the live distribution's settings. Then run this check again. **Never run the next
section while the distribution is drifted:** the update would write the template's values over the
live ones.

## Turn on the error pages, www redirect and headers

First look for the hand-made leftovers of the old console runbook. Their names differ from the
stack's (the function and policy here are `cadendengel-www-to-apex` and `cadendengel-site-headers`), so
nothing clashes, and they can stay until after this step:

```sh
aws cloudfront list-functions --query "FunctionList.Items[].Name"
aws cloudformation describe-stacks --stack-name cadendengel-security-headers --region us-east-2
aws cloudfront get-distribution-config --id EEFOQLPBESWP --query "DistributionConfig.[DefaultCacheBehavior.FunctionAssociations,DefaultCacheBehavior.ResponseHeadersPolicyId,CacheBehaviors.Items[].ResponseHeadersPolicyId]"
```

Note whether a function named **cadendengel-www-redirect** exists, whether a stack named
**cadendengel-security-headers** exists (`describe-stacks` fails with "does not exist" when it
does not), and whether either is attached to a behavior of `EEFOQLPBESWP` or of another
distribution. Attached to `EEFOQLPBESWP` would already have shown as drift at the gate. You need this
list for the cleanup section.

Create the update change set. Every parameter keeps its value except `ManageSiteSettings`:

```sh
aws cloudformation create-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name enable-site-settings --change-set-type UPDATE --template-body file://infrastructure/cloudfront/template.yaml --parameters ParameterKey=ManageSiteSettings,ParameterValue=true ParameterKey=Aliases,UsePreviousValue=true ParameterKey=AcmCertificateArn,UsePreviousValue=true ParameterKey=SiteOriginId,UsePreviousValue=true ParameterKey=SiteOriginDomainName,UsePreviousValue=true ParameterKey=SiteOriginAccessControlId,UsePreviousValue=true ParameterKey=SiteOriginAccessIdentity,UsePreviousValue=true ParameterKey=SiteCachePolicyId,UsePreviousValue=true ParameterKey=CounterApiOriginId,UsePreviousValue=true ParameterKey=CounterApiOriginDomainName,UsePreviousValue=true ParameterKey=CounterCachePolicyId,UsePreviousValue=true ParameterKey=CounterOriginRequestPolicyId,UsePreviousValue=true ParameterKey=PriceClass,UsePreviousValue=true
aws cloudformation wait change-set-create-complete --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name enable-site-settings
aws cloudformation describe-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name enable-site-settings --include-property-values
```

Review the change set before you execute it. It must show exactly:

- `Add` for `WwwRedirectFunction`;
- `Add` for `SecurityHeadersPolicy`;
- `Modify` for `SiteDistribution`, with `Replacement` `False`.

In the `Modify` entry the property changes may only be the added `CustomErrorResponses`, the
`FunctionAssociations` on the default behavior and the `ResponseHeadersPolicyId` on both behaviors.
A replacement of `SiteDistribution`, or any other change, means stop: delete the change set
(`aws cloudformation delete-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name enable-site-settings`)
and raise a card.

Then execute it and wait until the change has reached the edge:

```sh
aws cloudformation execute-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name enable-site-settings
aws cloudformation wait stack-update-complete --stack-name cadendengel-cloudfront --region us-east-2
aws cloudfront wait distribution-deployed --id EEFOQLPBESWP
```

## Check

Run this after `distribution-deployed` returns (an old cached error can take up to 10 seconds to clear).

- `curl -sI https://cadendengel.com/robots.txt` and `curl -sI https://cadendengel.com/sitemap.xml`
  both return `200`.
- `curl -sI https://cadendengel.com/no-such-page` returns `404` with `content-type: text/html`, and
  `curl -s https://cadendengel.com/no-such-page` shows the "Page not found" page.
- `curl -sI 'https://www.cadendengel.com/x?a=1'` returns `301` with `location: https://cadendengel.com/x?a=1`
  (the same path and query).
- `curl -sI https://cadendengel.com/` returns `200`, and https://cadendengel.com/ in a browser still
  loads with the visit counter.
- The same `curl -sI https://cadendengel.com/` includes:
  - `strict-transport-security: max-age=31536000`
  - `content-security-policy: default-src 'self'; script-src 'self'; ...` (the full value is in `template.yaml`)
  - `x-content-type-options: nosniff`
  - `referrer-policy: strict-origin-when-cross-origin`

  (`x-frame-options: SAMEORIGIN` and `x-xss-protection: 1; mode=block` come with them.)
- Open https://cadendengel.com/ with the browser console open (hard reload, so nothing comes from
  cache). In the light theme, and again after toggling to dark, the console must show no
  "Content Security Policy" or "Refused to ..." messages, the text must use the Inter font, and the
  images, the project popup and the visit counter must work.
- Do the same for https://cadendengel.com/404.html, in both the light and the dark theme: no
  "Content Security Policy" or "Refused to ..." messages, the theme colors and the styled "Back to the
  homepage" button. The 404 page has no theme toggle, so switch the theme on the home page first (or
  run `localStorage.setItem('theme', 'dark')`, then `'light'`, in the console) and reload. An unknown
  path such as https://cadendengel.com/no-such-page is checked the same way.

If anything is blocked or the page looks broken, roll back right away (see Rollback).

## Clean up the hand-made leftovers

Only after the Check passes. The stack's own function and policy are live and checked by now, so
there is no window without them. Use the list you made before the settings step; skip what does not exist.

1. **Detach.** The settings step replaced the function association and the headers policy of
   `EEFOQLPBESWP` with the stack's own, so nothing hand-made is left on it. Confirm with the
   `get-distribution-config` command from the settings section: the function ARN and the policy id
   must be the stack's. Do not edit this distribution by hand with `update-distribution`; that would make it drift from
   the stack. If **cadendengel-www-redirect** or the policy of the old stack is still attached to a
   behavior of another distribution, detach it there first (CloudFront console, that distribution, *Behaviors*).
2. **Delete the function** **cadendengel-www-redirect** (it must have no association):

   ```sh
   aws cloudfront describe-function --name cadendengel-www-redirect --query ETag --output text
   aws cloudfront delete-function --name cadendengel-www-redirect --if-match ETAG
   ```

   `ETAG` is the value the first command prints.
3. **Delete the stack** **cadendengel-security-headers** (CloudFront refuses to delete a policy that
   is still attached, and the stack then fails to delete):

   ```sh
   aws cloudformation delete-stack --stack-name cadendengel-security-headers --region us-east-2
   aws cloudformation wait stack-delete-complete --stack-name cadendengel-security-headers --region us-east-2
   ```

## Custom error responses apply to every behavior

CloudFront custom error responses are distribution-wide, so they also cover `/api/counter/*`. When the counter Worker (`infrastructure/counter-worker/`) answers 404 with its `{"error":"Unknown counter"}` JSON, the visitor's browser receives the `/404.html` page with status 404 instead. `client/src/App.jsx` already treats any non-OK counter response (`response.ok` is false) as a failed request, so the page behaves as before; only the body of the error differs. A 403 from the origin is changed the same way.

## Rollback

Each step can be undone on its own, newest first.

- **The settings step** (error pages, www redirect, headers): update the stack with
  `ManageSiteSettings` `false` and every other parameter `UsePreviousValue`, review it and run it:

  ```sh
  aws cloudformation create-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name disable-site-settings --change-set-type UPDATE --template-body file://infrastructure/cloudfront/template.yaml --parameters ParameterKey=ManageSiteSettings,ParameterValue=false ParameterKey=Aliases,UsePreviousValue=true ParameterKey=AcmCertificateArn,UsePreviousValue=true ParameterKey=SiteOriginId,UsePreviousValue=true ParameterKey=SiteOriginDomainName,UsePreviousValue=true ParameterKey=SiteOriginAccessControlId,UsePreviousValue=true ParameterKey=SiteOriginAccessIdentity,UsePreviousValue=true ParameterKey=SiteCachePolicyId,UsePreviousValue=true ParameterKey=CounterApiOriginId,UsePreviousValue=true ParameterKey=CounterApiOriginDomainName,UsePreviousValue=true ParameterKey=CounterCachePolicyId,UsePreviousValue=true ParameterKey=CounterOriginRequestPolicyId,UsePreviousValue=true ParameterKey=PriceClass,UsePreviousValue=true
  aws cloudformation wait change-set-create-complete --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name disable-site-settings
  aws cloudformation describe-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name disable-site-settings --include-property-values
  aws cloudformation execute-change-set --stack-name cadendengel-cloudfront --region us-east-2 --change-set-name disable-site-settings
  aws cloudformation wait stack-update-complete --stack-name cadendengel-cloudfront --region us-east-2
  aws cloudfront wait distribution-deployed --id EEFOQLPBESWP
  ```

  The change set must show `Remove` for `WwwRedirectFunction` and `SecurityHeadersPolicy` and `Modify`
  for `SiteDistribution` with `Replacement` `False`. Missing keys then reach visitors as S3's own
  error again, `www` serves the site again, and the headers are gone. An edge may keep serving a
  cached error page for up to the 10 second TTL. If the leftovers were not cleaned up yet, they are
  still there and unchanged.
- **The import:** do the settings rollback first if the settings are on, then
  `aws cloudformation delete-stack --stack-name cadendengel-cloudfront --region us-east-2`. Because of
  `DeletionPolicy: Retain` on `SiteDistribution`, deleting the stack leaves the distribution in place,
  unchanged and serving. Delete the stack with the settings still on and the function and policy are
  deleted while the distribution still uses them, which fails.
- **The code:** revert the pull requests that added this runbook and the template. That removes the
  files and the CI steps only; it changes nothing in AWS.

The leftover cleanup comes only after the Check passes, so a rollback never has to bring the hand-made
function or policy back.

## Later changes

After the import, a change to `infrastructure/cloudfront/` that is merged to `main` deploys by itself: the `deploy-cloudfront` job in `.github/workflows/deploy.yml` runs after the site deploy and updates stack `cadendengel-cloudfront` with `template.yaml`. It passes no parameter values, so every parameter keeps the value the stack already has.

- **Changing a parameter value** (for example `ManageSiteSettings`) is still a person's stack update, as in the runbook above. The job never changes a parameter.
- **Before the import** the stack does not exist, and the job only shows a warning that the import has not been run. It never creates the stack.
