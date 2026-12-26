import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import App from './App'

const PAGE_LOADS = '/api/counter/v1/cadendengel-portfolio/website-page-loads/'
const SESSIONS = '/api/counter/v1/cadendengel-portfolio/website-unique-sessions/'
const TS_KEY = '__cadendengelPortfolioSessionTimestamp__'
const GUARD = '__cadendengelPortfolioRawLoadCounted__'
const NOW = 1_800_000_000_000
const MINUTE = 60 * 1000

const stubFetch = (impl) => {
  const fetchMock = vi.fn(impl)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const okJson = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) })

const counterValues = (url) => okJson(url.includes('website-page-loads') ? { value: 1234 } : { value: 56 })

const urls = (fetchMock) => fetchMock.mock.calls.map(([url]) => url)

const resetState = () => {
  sessionStorage.clear()
  localStorage.clear()
  delete window[GUARD]
}

beforeEach(() => {
  resetState()
  // jsdom has no matchMedia: a stored theme keeps getInitialTheme from reaching it.
  localStorage.setItem('theme', 'light')
  vi.spyOn(Date, 'now').mockReturnValue(NOW)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  resetState()
})

describe('visit tracking', () => {
  it('(a) counts a fresh visit as a page load and a new session', async () => {
    const fetchMock = stubFetch(counterValues)
    render(<App />)

    expect(await screen.findByText(/^Last updated:/)).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(urls(fetchMock).some((url) => url.endsWith(`${PAGE_LOADS}up`))).toBe(true)
    expect(urls(fetchMock).some((url) => url.endsWith(`${SESSIONS}up`))).toBe(true)
    expect(screen.getByText('Website Traffic')).toBeTruthy()
    expect(screen.getByText((1234).toLocaleString())).toBeTruthy()
    expect(screen.getByText((56).toLocaleString())).toBeTruthy()
    expect(sessionStorage.getItem(TS_KEY)).toMatch(/^\d+$/)
    expect(sessionStorage.getItem(TS_KEY)).toBe(String(NOW))
  })

  it('(b) reads the session counter without incrementing it within 30 minutes, and refreshes the timestamp', async () => {
    sessionStorage.setItem(TS_KEY, String(NOW - 10 * MINUTE))
    const fetchMock = stubFetch(counterValues)
    render(<App />)

    await screen.findByText(/^Last updated:/)
    expect(urls(fetchMock).some((url) => url.endsWith(SESSIONS))).toBe(true)
    expect(urls(fetchMock).some((url) => url.includes('website-unique-sessions/up'))).toBe(false)
    expect(sessionStorage.getItem(TS_KEY)).toBe(String(NOW))
  })

  it('(c) counts a new session after 31 minutes', async () => {
    sessionStorage.setItem(TS_KEY, String(NOW - 31 * MINUTE))
    const fetchMock = stubFetch(counterValues)
    render(<App />)

    await screen.findByText(/^Last updated:/)
    expect(urls(fetchMock).some((url) => url.endsWith(`${SESSIONS}up`))).toBe(true)
  })

  it('(d) counts a new session when the stored timestamp is not a number', async () => {
    sessionStorage.setItem(TS_KEY, 'abc')
    const fetchMock = stubFetch(counterValues)
    render(<App />)

    await screen.findByText(/^Last updated:/)
    expect(urls(fetchMock).some((url) => url.endsWith(`${SESSIONS}up`))).toBe(true)
  })

  it('(e) shows the Portfolio Snapshot and forgets the session when the counter API is unreachable', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<App />)

    expect(await screen.findByText('Portfolio Snapshot')).toBeTruthy()
    expect(screen.queryByText('Website Traffic')).toBeNull()
    expect(screen.queryAllByText('Loading...')).toHaveLength(0)
    expect(sessionStorage.getItem(TS_KEY)).toBeNull()
  })

  it('(f) shows the Portfolio Snapshot when the counter API returns a server error', async () => {
    stubFetch(() => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) }))
    render(<App />)

    expect(await screen.findByText('Portfolio Snapshot')).toBeTruthy()
  })

  it('(g) shows the Portfolio Snapshot when the counter API returns no numeric value', async () => {
    stubFetch(() => okJson({}))
    render(<App />)

    expect(await screen.findByText('Portfolio Snapshot')).toBeTruthy()
  })

  it('(h) reads the page-load counter without incrementing it on a second render in the same page', async () => {
    window[GUARD] = true
    const fetchMock = stubFetch(counterValues)
    render(<App />)

    await screen.findByText(/^Last updated:/)
    expect(urls(fetchMock).some((url) => url.endsWith(PAGE_LOADS))).toBe(true)
    expect(urls(fetchMock).some((url) => url.includes('website-page-loads/up'))).toBe(false)
  })
})

describe('projects', () => {
  const texts = (root, selector) => [...root.querySelectorAll(selector)].map((el) => el.textContent)
  const cardFor = (title) => screen.getByRole('button', { name: `View details for ${title}` }).closest('article')
  const openCard = (title) => {
    fireEvent.click(screen.getByRole('button', { name: `View details for ${title}` }))
    return screen.getByRole('dialog', { name: title })
  }

  beforeEach(() => {
    stubFetch(counterValues)
  })

  it('shows the featured cards in order', () => {
    render(<App />)

    expect(texts(document, '#projects .project-title')).toEqual([
      'Software Factory',
      'CaughtOnDash',
      'Meal Prep Pantry',
      'PriceWatch',
      'Sonar',
      'FiberSync',
      'Visionary',
    ])
  })

  it('opens the right project from every How I Work link', () => {
    render(<App />)
    const howIWork = screen.getByRole('heading', { name: 'How I Work' }).closest('section')
    const links = [...howIWork.querySelectorAll('a[href^="#project-"]')]
    expect(links).toHaveLength(8)

    for (const link of links) {
      fireEvent.click(link)
      expect(screen.getByRole('dialog', { name: link.textContent })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
      expect(screen.queryByRole('dialog')).toBeNull()
    }
  })

  it('renders the CaughtOnDash card and opens its modal with only the GitHub link', () => {
    render(<App />)
    const summary = 'A dashcam upload and feed app with comments, likes and AI video analysis.'
    const card = cardFor('CaughtOnDash')

    expect(within(card).getByText(summary)).toBeTruthy()
    expect(card.querySelector('img')).toBeNull()

    const modal = openCard('CaughtOnDash')
    expect(within(modal).getByText(summary)).toBeTruthy()
    expect(texts(modal, '.tech-badge')).toEqual(['Django', 'React', 'Vite', 'PostgreSQL (Supabase)', 'Clerk'])
    expect(texts(modal, '.project-features li')).toEqual([
      'Upload clips as public, unlisted or private',
      'Comments, replies and likes',
      'Search by title, description or tag',
      'AI tags what it sees, like cars, trucks and traffic lights',
      'Analysis status updates live on the page',
    ])
    expect(within(modal).getByText("The video analysis doesn't run on the web server. A desktop worker on my own PC picks up approved videos, analyzes them and sends the results back. If it stops halfway, the site has to notice so the video can be queued again.")).toBeTruthy()
    expect(within(modal).queryByText('My Part')).toBeNull()

    const links = within(modal).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['GitHub →'])
    expect(links[0].getAttribute('href')).toBe('https://github.com/cadendengel/CaughtOnDash')
  })

  it('renders the Software Factory card and opens its modal with no links', () => {
    render(<App />)
    const summary = "My own system of planner, builder and tester agents that takes a card from idea to a merged, released change. Over 400 merged pull requests across 7 projects since Dec 12, 2026. The code is private, but I'm happy to walk through it."
    const card = cardFor('Software Factory')

    expect(within(card).getByText(summary)).toBeTruthy()
    expect(card.querySelector('img')).toBeNull()

    const modal = openCard('Software Factory')
    expect(within(modal).getByText(summary)).toBeTruthy()
    expect(texts(modal, '.tech-badge')).toEqual(['Claude Code', 'AI Agents', 'Python', 'SQLite', 'GitHub Actions'])
    expect(texts(modal, '.project-features li')).toEqual([
      'Turns each request into small tasks with clear acceptance criteria',
      'Builder agents write the change and open the pull request',
      'Separate tester agents check every criterion, then try to break it',
      'Asks me before anything risky',
      'Daily release, with the deploy watched afterwards',
    ])
    expect(within(modal).getByText("Agents sometimes say something works when it doesn't. So the agent that builds a change never signs off on it. A separate tester checks it against the criteria, and another one tries to prove it wrong before it can merge.")).toBeTruthy()
    expect(within(modal).queryByText('My Part')).toBeNull()
    expect(within(modal).queryByText('Links')).toBeNull()
    expect(modal.querySelectorAll('a')).toHaveLength(0)
  })

  it('links the factory line, directly after the highlighted item, to both new modals', () => {
    render(<App />)
    const item = document.querySelector('.then-now-highlight').nextElementSibling

    expect(item.textContent).toBe('Run my own software factory, where AI agents have merged over 400 pull requests across 7 of my projects since Dec 12 → Software Factory, CaughtOnDash')
    expect(item.classList.contains('then-now-highlight')).toBe(false)

    for (const title of ['Software Factory', 'CaughtOnDash']) {
      fireEvent.click(within(item).getByRole('link', { name: title }))
      expect(screen.getByRole('dialog', { name: title })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
      expect(screen.queryByRole('dialog')).toBeNull()
    }
  })

  it('counts the featured cards in the Portfolio Snapshot', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<App />)

    await screen.findByText('Portfolio Snapshot')
    expect(screen.getByText('Projects', { selector: '.traffic-metric-label' }).nextElementSibling.textContent).toBe('7')
    expect(document.querySelectorAll('#projects .project-card')).toHaveLength(7)
  })

  it('describes the FiberSync picture', () => {
    render(<App />)
    const card = cardFor('FiberSync')
    const modal = openCard('FiberSync')

    for (const image of [card.querySelector('img'), modal.querySelector('img')]) {
      expect(image.getAttribute('src')).toBe('/img/fibersync-preview.jpg')
      expect(image.getAttribute('width')).toBe('1600')
      expect(image.getAttribute('height')).toBe('800')
      expect(image.getAttribute('alt')).toBe('FiberSync chat with a list of channels, a group conversation about a weekend hike, the users online and an open direct message')
    }
  })
})
