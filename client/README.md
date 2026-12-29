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
│   ├── ProjectClip.jsx # Silent clip in place of a project's still picture
│   ├── clipsContext.js # One pause or play for every project clip
│   ├── homepageProjects.js # Picks the projects the homepage shows
│   ├── App.css        # Component-specific styles
│   ├── index.css      # Global styles and theme variables
│   ├── main.jsx       # Homepage entry point
│   └── projects.jsx   # Entry point of the page with every project
├── index.html         # Homepage HTML template
├── projects.html      # HTML template of /projects.html, the page with every project
└── package.json       # Dependencies and scripts
```

## Deployment

The site is served from S3 behind CloudFront at cadendengel.com. Every merge to `main` runs the GitHub Actions workflow `.github/workflows/deploy.yml` ("Deploy Vite site to S3"):

- The `deploy` job builds `client/`, syncs `dist/` to S3 and invalidates the CloudFront cache. It leaves the resume PDF out.
- The `deploy-resume` job runs after it and prints the resume from `resume/page.html` and the numbers in `public/stats.json`. It uploads a new PDF only when the page, its font or one of the two rounded numbers changed. When that fails, the run turns red, the site stays released and the live PDF stays up; `public/img/Caden_Dengel_Resume.pdf` is uploaded only when no PDF is live.
- The last job, `check-live`, calls `.github/workflows/live-check.yml` ("Live check") and shows as `check-live / browser`. It checks that the apex and www homepages answer with the site's title, then opens both and `https://cadendengel.com/projects.html` in a browser and compares each with the same page of a fresh build of the same commit. It turns the run red if either check fails, and keeps screenshots of a failed browser check for 14 days. To run it by hand without deploying: `gh workflow run live-check.yml --ref main`. To put the last good version back, follow the [rollback runbook](../infrastructure/ROLLBACK.md).
- The counter Worker (`infrastructure/counter-worker/`) is not deployed by this workflow; a person deploys it with wrangler ([switch-over runbook](../infrastructure/counter-worker/README.md#switch-over)).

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

Once that is live, browser calls to `/api/counter/...` stay same-origin and no longer hit CORS blocks.

## Contact

Caden Dengel - caden.d.dengel@gmail.com

Portfolio: [cadendengel.com](https://cadendengel.com)

LinkedIn: [linkedin.com/in/cadendengel](https://linkedin.com/in/cadendengel)

GitHub: [github.com/cadendengel](https://github.com/cadendengel)

## License

© 2026 Caden Dengel. All Rights Reserved.

The code in this repository is available for viewing and reference purposes only. You may not copy, modify, distribute, or use this code for your own portfolio without explicit written permission. Feel free to learn from the code structure and techniques, but please create your own original work.
