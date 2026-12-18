# Security headers

The response headers policy now lives in `infrastructure/cloudfront/template.yaml`, as the resource
`SecurityHeadersPolicy` (policy name `cadendengel-site-headers`). It repeats the values of the AWS
managed `SecurityHeadersPolicy` (HSTS, nosniff, frame options, referrer policy, XSS protection) and
adds a Content-Security-Policy that allows the site's own files and Google Fonts. A cache behavior
can carry only one response headers policy, which is why this is a copy of the managed one and not
the managed one plus a CSP.

It ships with the rest of the distribution, as described in `infrastructure/cloudfront/README.md`
(the import runbook and its settings step). Nothing in this folder is deployed on its own.

## Preview locally

To see what the policy will do, build the site and serve it with the template's headers:

```sh
cd client && npm run build && cd ..
node infrastructure/security-headers/serve-with-headers.mjs --port 4173
```

Then open http://127.0.0.1:4173/ and http://127.0.0.1:4173/404.html with the browser console open.
`serve-with-headers.mjs` reads the header values from `infrastructure/cloudfront/template.yaml`.

## Rule for later changes

The CSP allows only the site itself, `https://fonts.googleapis.com` (styles) and
`https://fonts.gstatic.com` (fonts), plus `data:` images. Any pull request that adds a new external
origin (fonts, scripts, images, fetch targets) or an inline script or inline event handler
(`<script>...</script>`, `onload=`, `onclick=` in HTML) must update the CSP in
`infrastructure/cloudfront/template.yaml` (`SecurityHeadersPolicy`) in the same pull request. Prefer
moving inline code into a file under `client/public/`, as `theme-init.js` does, over adding
`'unsafe-inline'` or a hash. After the template changes, the update reaches the distribution through
the process in `infrastructure/cloudfront/README.md`.
