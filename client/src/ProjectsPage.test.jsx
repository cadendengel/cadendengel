import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import App, { projects } from './App'

const ORDER = ['factory', 'caughtondash', 'meal-prep-pantry', 'pricewatch', 'haystack', 'fibersync', 'visionary', 'mle']
const titleOf = (id) => projects.find((project) => project.id === id).title

const renderPage = () => render(<App page="projects" />)
const cards = () => [...document.querySelectorAll('.project-card')]

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ value: 1 }) })))
  // jsdom has none of these three; a project with a clip needs them all.
  vi.stubGlobal('matchMedia', vi.fn((query) => ({ matches: false, media: query })))
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

describe('projects page', () => {
  it('shows every project once, in order, under the heading All Projects', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'All Projects', level: 2 })).toBeTruthy()
    expect(cards().map((card) => card.id)).toEqual(ORDER.map((id) => `project-${id}`))
    expect(cards().map((card) => card.querySelector('.project-title').textContent)).toEqual(ORDER.map(titleOf))
    expect(projects).toHaveLength(ORDER.length)
  })

  it.each(ORDER)('opens the pop-up of %s, closes it with Escape and returns the focus', async (id) => {
    renderPage()
    const title = titleOf(id)
    const opener = screen.getByRole('button', { name: `View details for ${title}` })
    opener.focus()
    fireEvent.click(opener)

    const dialog = screen.getByRole('dialog', { name: title })
    expect(within(dialog).getByRole('heading', { name: title })).toBeTruthy()
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close details' }))

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('starts main with a link back to the homepage', () => {
    renderPage()
    const back = screen.getByRole('link', { name: 'Back to homepage' })

    expect(back.getAttribute('href')).toBe('/')
    expect(document.querySelector('main a, main button, main h2')).toBe(back)
  })

  it('has the resume, a working theme button and the footer', () => {
    renderPage()
    expect(screen.getByRole('link', { name: 'Resume' }).getAttribute('href')).toBe('/img/Caden_Dengel_Resume.pdf')
    expect(within(screen.getByRole('contentinfo')).getByRole('link').getAttribute('href')).toMatch(/^mailto:/)

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  it('counts no visit and has no traffic card, while the homepage asks for its two numbers and the factory file', async () => {
    renderPage()
    expect(document.querySelector('.traffic-card')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    expect(sessionStorage).toHaveLength(0)
    cleanup()

    render(<App />)
    await waitFor(() => expect(screen.queryAllByText('Loading...')).toHaveLength(0))
    const urls = fetch.mock.calls.map(([url]) => url)
    expect(urls).toHaveLength(3)
    expect(urls.filter((url) => url.startsWith('/api/counter/'))).toHaveLength(2)
    expect(urls.filter((url) => url === '/stats.json')).toHaveLength(1)
  })

  it('shows the same cards as the homepage, with a clip and without a picture', () => {
    const haystack = projects.find((project) => project.id === 'haystack')
    const original = { ...haystack }
    try {
      Object.assign(haystack, { image: '/img/made-up.jpg', imageWidth: 960, imageHeight: 540, clip: '/img/made-up.mp4' })
      render(<App />)
      // The homepage's last card is a link to this page, not a project.
      const homeCards = [...document.querySelectorAll('article.project-card')].map((card) => card.outerHTML)
      cleanup()

      renderPage()
      expect(document.querySelector('#project-haystack video').getAttribute('poster')).toBe('/img/made-up.jpg')
      expect(document.querySelector('#project-mle .project-image-placeholder').textContent).toBe(titleOf('mle'))
      expect(homeCards.length).toBeGreaterThan(0)
      const pageCards = cards().map((card) => card.outerHTML)
      for (const card of homeCards) expect(pageCards).toContain(card)
    } finally {
      cleanup()
      for (const key of Object.keys(haystack)) delete haystack[key]
      Object.assign(haystack, original)
    }
  })
})

describe('projects.html', () => {
  const page = (name) => new DOMParser().parseFromString(readFileSync(name, 'utf8'), 'text/html')
  const contents = (doc, selector) => [...doc.querySelectorAll(selector)].map((el) => el.getAttribute('content'))

  it('has its own title, description and address', () => {
    const doc = page('projects.html')
    const title = 'All Projects - Caden Dengel'
    const description = 'Every project by Caden Dengel, from AI agents and full-stack apps to machine learning on encrypted data.'
    const url = 'https://cadendengel.com/projects.html'

    expect(doc.title).toBe(title)
    expect(doc.querySelector('link[rel="canonical"]').getAttribute('href')).toBe(url)
    expect(contents(doc, 'meta[name="description"]')).toEqual([description])
    expect(contents(doc, 'meta[property="og:title"], meta[name="twitter:title"]')).toEqual([title, title])
    expect(contents(doc, 'meta[property="og:description"], meta[name="twitter:description"]')).toEqual([description, description])
    expect(contents(doc, 'meta[property="og:url"], meta[name="twitter:url"]')).toEqual([url, url])
  })

  it('has the icon, fonts and first scripts of the homepage', () => {
    const shared = (doc) => [...doc.querySelectorAll('head link:not([rel="canonical"]), head script, head noscript')].map((el) => el.outerHTML)

    expect(shared(page('projects.html'))).toEqual(shared(page('index.html')))
  })
})
