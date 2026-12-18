# Caden Dengel - Portfolio Website

My personal portfolio website showcasing my web development projects, technical skills, and professional experience.

## Built With

- **React** - Frontend framework
- **Vite** - Build tool and dev server
- **CSS** - Custom styling with CSS variables for theming
- **JavaScript** - Modern JavaScript features

## Features

- Dark/Light theme toggle with localStorage persistence
- Responsive design
- Lazy loading
- SEO-optimized with meta tags and Open Graph
- Professional project showcase
- How I Work section comparing "Where I started" with "What I do now"

## Development

### Prerequisites

- Node.js 20.19+ or 22.12+ (Vite 8's supported range; CI uses Node 22)
- npm

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
client/
├── public/
│   └── img/           # Images and static assets
├── src/
│   ├── App.jsx        # Main application component
│   ├── App.css        # Component-specific styles
│   ├── index.css      # Global styles and theme variables
│   └── main.jsx       # Application entry point
├── index.html         # HTML template
└── package.json       # Dependencies and scripts
```

## Deployment

The site is served from S3 behind CloudFront at cadendengel.com. Every merge to `main` runs the GitHub Actions workflow `.github/workflows/deploy.yml` ("Deploy Vite site to S3"):

- The `deploy` job builds `client/`, syncs `dist/` to S3 and invalidates the CloudFront cache.
- The `deploy-counter-proxy` job runs `sam build` and `sam deploy` for `infrastructure/counter-proxy/template.yaml`.

### Counter API Proxy Requirement

Traffic counters are requested from `/api/counter/...` on the same origin to avoid browser CORS errors.

- In production, CloudFront routes `/api/counter/*` to the Cloudflare Worker in `infrastructure/counter-worker/`, which keeps the counts in a D1 database. The switch from the Lambda is a person's runbook: [infrastructure/counter-worker/README.md](../infrastructure/counter-worker/README.md#switch-over).
- Local dev and preview use a small Vite plugin in `vite.config.js` that answers every `/api/counter/*` request with `{"value": 0}` and makes no network call.

#### AWS S3 Hosting

S3 static website hosting alone cannot proxy `/api/counter/*`.

- Put CloudFront in front of your S3 bucket.
- Add a behavior for path pattern `/api/counter/*`.
- Route that behavior to the Cloudflare Worker in `infrastructure/counter-worker/` (a custom origin on its workers.dev host, HTTPS only, cache policy Managed-CachingDisabled, an origin request policy that does not forward the viewer Host header). The steps are in the [switch-over runbook](../infrastructure/counter-worker/README.md#switch-over).
- Keep your site assets (`/*`) routed to the S3 origin.

#### Deploy Included Lambda Proxy (SAM)

This repo includes the counter Lambda at `infrastructure/counter-proxy/index.mjs` and a SAM template at `infrastructure/counter-proxy/template.yaml`.

CI deploys the stack (`cadendengel-counter-proxy`) on every merge to `main`; nobody runs `sam deploy` by hand.

One-time CloudFront setup, using the `CounterProxyApiUrl` output of the stack:

- Add an origin pointing to the API Gateway domain (the host part of `CounterProxyApiUrl`).
- Add behavior `/api/counter/*` to that origin.
- Set viewer protocol policy to `Redirect HTTP to HTTPS`.
- Disable caching for this behavior (Managed-CachingDisabled recommended).

Once that is live, browser calls to `/api/counter/...` stay same-origin and no longer hit CORS blocks.

## Contact

Caden Dengel - caden.d.dengel@gmail.com

Portfolio: [cadendengel.com](https://cadendengel.com)

LinkedIn: [linkedin.com/in/cadendengel](https://linkedin.com/in/cadendengel)

GitHub: [github.com/cadendengel](https://github.com/cadendengel)

## License

© 2026 Caden Dengel. All Rights Reserved.

The code in this repository is available for viewing and reference purposes only. You may not copy, modify, distribute, or use this code for your own portfolio without explicit written permission. Feel free to learn from the code structure and techniques, but please create your own original work.
