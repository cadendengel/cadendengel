# Security headers: deploy and attach by hand

`template.yaml` defines one CloudFront response headers policy, `cadendengel-security-headers`. It
repeats the values of the AWS managed `SecurityHeadersPolicy` (HSTS, nosniff, frame options,
referrer policy, XSS protection) and adds a Content-Security-Policy that allows the site's own files
and Google Fonts. A cache behavior can carry only one response headers policy, which is why this is
a copy of the managed one and not the managed one plus a CSP.

## Why this stack is separate and manual

- The CloudFront distribution `EEFOQLPBESWP` is not in this repo's infrastructure code, so no
  template can attach the policy to it.
- The GitHub Actions deploy role (`TrustPolicy_cadendengel`) can only invalidate CloudFront
  (`cloudfront:CreateInvalidation`). It can't create the policy or change the distribution, and
  `.github/workflows/deploy.yml` has no step for this stack.
- No factory session or CI job touches the AWS account. A person with admin rights in account
  271995868497 runs every command below, with their own credentials.

## Before you start

Wait until the pull request that added this folder has merged and its "Deploy Vite site to S3" run
on `main` has finished. That deploy is the one that removes the inline theme script from
`index.html`; with the policy attached before it, the live page would load its old inline script
and the CSP would block it.

The pull request that moves the Inter font loader and the 404 page's theme script and styles into
files (`/font-loader.js`, `/theme-init.js` loaded by `/404.html`, and `/404.css`) must also be merged
and deployed first. Before that deploy, the live home page still turns the Inter font on with an
inline `onload` handler (the CSP would block it, so Inter would not load), and `/404.html` still has
an inline script and style (it would lose its theme and all its styling).

To see locally what the policy will do, build the site and serve it with the template's headers:

```sh
cd client && npm run build && cd ..
node infrastructure/security-headers/serve-with-headers.mjs --port 4173
```

Then open http://127.0.0.1:4173/ and http://127.0.0.1:4173/404.html with the browser console open.

## 1. Deploy the stack

```sh
aws cloudformation deploy --template-file infrastructure/security-headers/template.yaml --stack-name cadendengel-security-headers --region us-east-2
```

CloudFront policies are global, so the region only decides where the stack itself lives.

## 2. Read the PolicyId

```sh
aws cloudformation describe-stacks --stack-name cadendengel-security-headers --region us-east-2 --query "Stacks[0].Outputs[?OutputKey=='PolicyId'].OutputValue" --output text
```

In the console: CloudFormation (us-east-2) > Stacks > `cadendengel-security-headers` > Outputs >
`PolicyId`. The policy also shows up under CloudFront > Policies > Response headers > Custom.

## 3. Attach it to every cache behavior of EEFOQLPBESWP

The distribution has two behaviors: **Default (\*)** (the S3 site) and **`/api/counter/*`** (the
counter proxy). Both get the policy.

### In the console

1. CloudFront > Distributions > `EEFOQLPBESWP` > Behaviors.
2. Select **Default (\*)** > Edit. Under "Cache key and origin requests", set
   **Response headers policy** to `cadendengel-security-headers`. Save changes.
3. Do the same for **`/api/counter/*`**.
4. If the Behaviors tab lists any other behavior, give it the policy too.

### With the CLI

```sh
aws cloudfront get-distribution-config --id EEFOQLPBESWP > dist-config.json
```

1. Note the `ETag` value at the top of `dist-config.json`.
2. Make `dist-config-update.json` from only the `DistributionConfig` object (everything inside
   it, not the outer `ETag` wrapper).
3. In it, set `"ResponseHeadersPolicyId": "<PolicyId>"` in `DefaultCacheBehavior` and in every
   entry of `CacheBehaviors.Items` (the `/api/counter/*` one included).
4. Apply it and wait:

```sh
aws cloudfront update-distribution --id EEFOQLPBESWP --if-match <ETag> --distribution-config file://dist-config-update.json
aws cloudfront wait distribution-deployed --id EEFOQLPBESWP
```

In the console, wait until the distribution's "Last modified" shows **Deployed** instead of
Deploying.

## 4. Check

```sh
curl -sI https://cadendengel.com/
```

The response must include:

- `strict-transport-security: max-age=31536000`
- `content-security-policy: default-src 'self'; script-src 'self'; ...` (the full value in `template.yaml`)
- `x-content-type-options: nosniff`
- `referrer-policy: strict-origin-when-cross-origin`

(`x-frame-options: SAMEORIGIN` and `x-xss-protection: 1; mode=block` come with them.)

Then open https://cadendengel.com/ with the browser console open (hard reload, so nothing comes from
cache). In the light theme and again after toggling to dark, the console must show no
"Content Security Policy" or "Refused to ..." messages, the text must use the Inter font, and the
images, the project popup and the visit counter must work. If anything is blocked or the page
looks broken, roll back right away.

Do the same for https://cadendengel.com/404.html, in both the light and the dark theme: the console
must show no "Content Security Policy" or "Refused to ..." messages, and the page must show its
theme colors and its styled "Back to the homepage" button. The 404 page has no theme toggle, so
switch the theme on the home page first (or run `localStorage.setItem('theme', 'dark')`, then
`'light'`, in the console) and reload. Once the error responses from
`infrastructure/cloudfront/README.md` are set, check an unknown path such as
https://cadendengel.com/no-such-page the same way.

## Rollback

Order matters: CloudFront won't delete a policy that is still attached.

1. Detach: in the console, edit **Default (\*)** and **`/api/counter/*`** (and any other
   behavior) and set **Response headers policy** to none. With the CLI, repeat step 3 but remove
   the `ResponseHeadersPolicyId` keys, then run `update-distribution` with the new ETag.
2. Wait until the distribution shows **Deployed**
   (`aws cloudfront wait distribution-deployed --id EEFOQLPBESWP`).
3. Delete the stack:

```sh
aws cloudformation delete-stack --stack-name cadendengel-security-headers --region us-east-2
```

Detaching alone already restores the old headers; deleting the stack can wait.

## Rule for later changes

The CSP allows only the site itself, `https://fonts.googleapis.com` (styles) and
`https://fonts.gstatic.com` (fonts), plus `data:` images. Any pull request that adds a new external
origin (fonts, scripts, images, fetch targets) or an inline script or inline event handler
(`<script>...</script>`, `onload=`, `onclick=` in HTML) must update the CSP in `template.yaml` in the
same pull request. Prefer moving inline code into a file under `client/public/`, as
`theme-init.js` does, over adding `'unsafe-inline'` or a hash. After the template changes, redeploy
the stack with the command in step 1; the attached policy updates in place.
