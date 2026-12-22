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

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    counterStub(),
  ],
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
