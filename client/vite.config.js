import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'

// Answers /api/counter locally with {"value":0} on the dev and preview servers,
// so no page load calls a third-party counter. Production uses CloudFront + the Cloudflare Worker.
function counterStub() {
  const middleware = (req, res, next) => {
    const path = (req.url ?? '').split('?')[0]
    if (!path.startsWith('/api/counter')) {
      next()
      return
    }
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify({ value: 0 }))
  }

  return {
    name: 'counter-stub',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

// Ad blockers block any address with "-ad-" in it. Vite's default file hash uses all letters and "-",
// so a release once named the stylesheet index-AD-K5pe4.css and visitors with a blocker saw the site
// without styles. Hashes are hex (see hashCharacters below); the build fails if a name breaks that.
function safeAssetNames() {
  return {
    name: 'safe-asset-names',
    generateBundle(_options, bundle) {
      const bad = Object.keys(bundle).filter(
        (file) => file.startsWith('assets/') && !/^assets\/[A-Za-z]+-[0-9a-f]{8}\.[a-z0-9]+$/.test(file),
      )
      if (bad.length > 0) {
        this.error(`Ad blockers could block these file names: ${bad.join(', ')}`)
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    counterStub(),
    safeAssetNames(),
  ],
  build: {
    rolldownOptions: {
      input: ['index.html', 'projects.html'],
      output: { hashCharacters: 'hex' },
    },
  },
  test: {
    environment: 'jsdom',
    // Node's own Web Storage global would replace jsdom's localStorage on Node 25+.
    execArgv: ['--no-experimental-webstorage'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      reporter: ['text', 'text-summary'],
    },
  },
})
