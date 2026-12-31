import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, act } from '@testing-library/react'
import App, { projects } from './App'

// The real numbers come from public/stats.json, which changes daily. These also differ from the last
// known ones, so a sentence with a typed number fails.
vi.mock('virtual:factory-numbers', () => ({ default: { mergedPrs: '2,300', projects: '11' } }))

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
  // A stored theme, so the page does not ask matchMedia for the system's.
  localStorage.setItem('theme', 'light')
  // jsdom has no layout and plays no media: every project clip stays out of view.
  vi.stubGlobal('matchMedia', vi.fn((query) => ({ matches: false, media: query })))
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(Date, 'now').mockReturnValue(NOW)
  // jsdom has no matchMedia: the clips ask it for reduced motion.
  vi.stubGlobal('matchMedia', vi.fn((query) => ({ matches: false, media: query })))
  // jsdom has no IntersectionObserver and no media playback: no clip is ever in view.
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
  vi.useRealTimers()
  resetState()
})

describe('visit tracking', () => {
  it('(a) counts a fresh visit as a page load and a new session', async () => {
    const fetchMock = stubFetch(counterValues)
    render(<App />)

    expect(await screen.findByText(/^Last updated:/)).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(urls(fetchMock).filter((url) => url.startsWith('/api/counter/'))).toHaveLength(2)
    expect(urls(fetchMock).filter((url) => url === '/stats.json')).toHaveLength(1)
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

  it('shows the first five projects in order, then the link card', () => {
    render(<App />)

    expect(texts(document, '#projects .project-title')).toEqual([
      'Software Factory',
      'CaughtOnDash',
      'Meal Prep Pantry',
      'PriceWatch',
      'Haystack',
      'All Projects',
    ])
  })

  it('shows Haystack with its summary, and the old name nowhere', () => {
    render(<App />)
    const card = cardFor('Haystack')

    expect(within(card).getByText('Haystack', { selector: '.project-title' })).toBeTruthy()
    expect(within(card).getByText('A tool I built that pulls public government data to find companies worth contacting.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Sonar')
  })

  it('ends the homepage list with one link to the page with every project', () => {
    render(<App />)
    const card = document.querySelector('#projects .project-list').lastElementChild

    expect(card.tagName).toBe('A')
    expect(card.classList.contains('project-card')).toBe(true)
    expect(card.getAttribute('href')).toBe('/projects.html')
    expect(card.getAttribute('target')).toBe('_blank')
    expect(card.getAttribute('rel')).toBe('noopener')
    expect(card.querySelector('.project-image-wrap').textContent).toBe(`${projects.length} projects`)
    expect(card.querySelector('.project-title').textContent).toBe('All Projects')
    expect(card.querySelector('.project-summary').textContent).toBe(`See all ${projects.length} projects on one page.`)
    expect(within(card).getByText('See all projects →')).toBeTruthy()
    // The live link check clicks these and expects a pop-up.
    expect(card.querySelector('a, button, .project-details-btn')).toBeNull()

    fireEvent.click(card)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('has no link card on the page with every project', () => {
    render(<App page="projects" />)

    expect(document.querySelectorAll('article.project-card')).toHaveLength(projects.length)
    expect(document.querySelector('a.project-card')).toBeNull()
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
    const expectPicture = (container) => {
      const videos = container.querySelectorAll('video')
      expect(videos).toHaveLength(1)
      expect(videos[0].getAttribute('poster')).toBe('/img/caughtondash-preview.jpg')
      expect(videos[0].getAttribute('width')).toBe('1600')
      expect(videos[0].getAttribute('height')).toBe('800')
      expect(videos[0].getAttribute('aria-label')).toBe('CaughtOnDash feed with dashcam videos of a snowy road, a rainy road and a bridge, then a search for bus that finds one video: it opens with the summary the app wrote and a list of what was seen and when, and a click on the time next to bus jumps the video to a bus on a city street')
    }

    expect(projects.find((project) => project.id === 'caughtondash').clip).toBe('/img/caughtondash-preview.mp4')
    expect(within(card).getByText(summary)).toBeTruthy()
    expectPicture(card)
    expect(card.querySelector('.project-image-placeholder')).toBeNull()

    const modal = openCard('CaughtOnDash')
    expectPicture(modal)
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
    const summary = "My own system of planner, builder and tester agents that takes a card from idea to a merged, released change. Over 2,300 merged pull requests across 11 projects since Dec 12, 2026. The code is private, but I'm happy to walk through it."
    const card = cardFor('Software Factory')

    expect(within(card).getByText(summary)).toBeTruthy()
    expect(card.querySelector('.project-image-placeholder')).toBeNull()

    const modal = openCard('Software Factory')
    expect(projects.find((project) => project.id === 'factory').clip).toBe('/img/software-factory-preview.mp4')
    for (const place of [card, modal]) {
      const clips = place.querySelectorAll('video')
      expect(clips).toHaveLength(1)
      expect(clips[0].getAttribute('poster')).toBe('/img/software-factory-preview.jpg')
      expect(clips[0].getAttribute('width')).toBe('1600')
      expect(clips[0].getAttribute('height')).toBe('800')
      expect(clips[0].getAttribute('aria-label')).toBe('Task board of the software factory with example tasks: autodev and autoqa work on several at once, and tasks move from Ready to In Progress, to QA and to Live')
      expect(place.querySelector('img')).toBeNull()
    }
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

  it('plays the described PriceWatch clip on the card and in the pop-up', () => {
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback) { this.callback = callback; observers.push(this) }
      observe(target) { this.target = target }
      disconnect() {}
    })
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    render(<App />)
    const alt = 'Time lapse of the PriceWatch dashboard over one week: used prices of the parts in two PCs change, and their totals and graphs move with them'

    for (const findRoot of [() => cardFor('PriceWatch'), () => openCard('PriceWatch')]) {
      const video = within(findRoot()).getByLabelText(alt)
      expect(video.getAttribute('poster')).toBe('/img/pricewatch-preview.jpg')
      expect(video.getAttribute('width')).toBe('1600')
      expect(video.getAttribute('height')).toBe('800')

      act(() => observers.find((o) => o.target === video).callback([{ isIntersecting: true }]))
      expect(video.getAttribute('src')).toBe('/img/pricewatch-preview.mp4')
      expect(play.mock.contexts).toContain(video)
    }
  })

  it('plays the described clip of the program on its card and in its pop-up', () => {
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback) { this.callback = callback; observers.push(this) }
      observe(target) { this.target = target }
      disconnect() {}
    })
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const { title } = projects.find((project) => project.clip === '/img/haystack-preview.mp4')
    const alt = 'The program runs in a terminal: it scores 41,386 made-up companies, then lists the five best leads with their scores'
    render(<App />)

    for (const findRoot of [() => cardFor(title), () => openCard(title)]) {
      const video = within(findRoot()).getByLabelText(alt)
      expect(video.getAttribute('poster')).toBe('/img/haystack-preview.jpg')
      expect(video.getAttribute('width')).toBe('1600')
      expect(video.getAttribute('height')).toBe('800')

      act(() => observers.find((o) => o.target === video).callback([{ isIntersecting: true }]))
      expect(video.getAttribute('src')).toBe('/img/haystack-preview.mp4')
      expect(play.mock.contexts).toContain(video)
    }
  })

  it('links the factory line, directly after the highlighted item, to both new modals', () => {
    render(<App />)
    const item = document.querySelector('.then-now-highlight').nextElementSibling

    expect(item.textContent).toBe('Run my own software factory, where AI agents have merged over 2,300 pull requests across 11 of my projects since Dec 12 → Software Factory, CaughtOnDash')
    expect(item.classList.contains('then-now-highlight')).toBe(false)

    for (const title of ['Software Factory', 'CaughtOnDash']) {
      fireEvent.click(within(item).getByRole('link', { name: title }))
      expect(screen.getByRole('dialog', { name: title })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
      expect(screen.queryByRole('dialog')).toBeNull()
    }
  })

  it('describes the Meal Prep Pantry picture', () => {
    render(<App />)
    const alt = "Meal Prep Pantry's list of nine meals such as Chicken Burrito Bowls and Turkey Chili, then a closer look at one meal's calories, macros and cost per serving, its servings changed from 4 to 6 and saved, and the new numbers on that meal in the list"
    const card = cardFor('Meal Prep Pantry')

    expect(projects.find((project) => project.id === 'meal-prep-pantry').clip).toBe('/img/meal-prep-pantry-preview.mp4')
    for (const root of [card, openCard('Meal Prep Pantry')]) {
      const video = root.querySelector('video')
      expect(video.getAttribute('poster')).toBe('/img/meal-prep-pantry-preview.jpg')
      expect(video.getAttribute('width')).toBe('1600')
      expect(video.getAttribute('height')).toBe('800')
      expect(video.getAttribute('aria-label')).toBe(alt)
    }
  })

  it('counts all projects in the Portfolio Snapshot, also those without a card', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<App />)

    await screen.findByText('Portfolio Snapshot')
    expect(screen.getByText('Projects', { selector: '.traffic-metric-label' }).nextElementSibling.textContent).toBe('8')
    expect(projects).toHaveLength(8)
    expect(document.querySelectorAll('#projects article.project-card')).toHaveLength(5)
  })

  it('shows the hero, location, PriceWatch and About Me wording', () => {
    render(<App />)

    expect(screen.getByText("At work I built an AI QA assistant, and with it I took over QA for all of our projects. I've QA'd 973 tickets in six months, up to 274 in a month, and I give 93% of our client QA verdicts. On the automated side, it QA'd about 2,300 internal tickets in 11 weeks with no one in the loop.")).toBeTruthy()
    // the hero and the footer
    expect(screen.getAllByText('DFW, Austin, and San Antonio, TX')).toHaveLength(2)
    expect(within(cardFor('PriceWatch')).getByText('A personal AI agent that tracks prices on any product I add across eBay, Amazon and other stores, checks Facebook Marketplace when I ask, then uses Claude to summarize the deals and chart prices.')).toBeTruthy()
    expect(screen.getByText('Outside of work, I like building PCs and messing with hardware. I built PriceWatch to find deals on parts for my current PC, and now it tracks just about anything. I also like to play guitar, work out, read, and cook.')).toBeTruthy()
  })

  it('describes the FiberSync picture', () => {
    expect(projects.find((project) => project.id === 'fibersync').clip).toBe('/img/fibersync-preview.mp4')
    render(<App page="projects" />)
    const card = cardFor('FiberSync')
    const modal = openCard('FiberSync')

    for (const video of [card.querySelector('video'), modal.querySelector('video')]) {
      expect(video.getAttribute('poster')).toBe('/img/fibersync-preview.jpg')
      expect(video.getAttribute('width')).toBe('1600')
      expect(video.getAttribute('height')).toBe('800')
      expect(video.getAttribute('aria-label')).toBe('FiberSync chat in real time: messages about a weekend hike arrive from different people, one gets a reaction, and a direct message goes back and forth')
    }
  })
})

describe('clips in the projects array', () => {
  const MAX_CLIP_BYTES = 2 * 1024 * 1024

  const clipProblems = (list, publicDir) => list.filter((project) => project.clip !== undefined).flatMap(({ id, clip, image }) => {
    const problems = image ? [] : [`${id}: a clip needs an image`]
    if (!/^\/img\/.+\.mp4$/.test(clip)) return [...problems, `${id}: ${clip} is not an .mp4 under /img/`]
    const file = statSync(join(publicDir, clip), { throwIfNoEntry: false })
    if (!file?.isFile()) problems.push(`${id}: ${clip} does not exist`)
    else if (file.size > MAX_CLIP_BYTES) problems.push(`${id}: ${clip} is over 2 MB`)
    return problems
  })

  it('exist, are at most 2 MB and have an image', () => {
    expect(clipProblems(projects, join(import.meta.dirname, '../public'))).toEqual([])
  })

  it('are reported when they are missing, too big, without an image or not an .mp4 under /img/', () => {
    const publicDir = mkdtempSync(join(tmpdir(), 'clips-'))
    try {
      mkdirSync(join(publicDir, 'img'))
      writeFileSync(join(publicDir, 'img/limit.mp4'), new Uint8Array(MAX_CLIP_BYTES))
      writeFileSync(join(publicDir, 'img/big.mp4'), new Uint8Array(MAX_CLIP_BYTES + 1))
      const image = '/img/still.jpg'

      expect(clipProblems([
        { id: 'no-clip' },
        { id: 'good', image, clip: '/img/limit.mp4' },
        { id: 'missing', image, clip: '/img/missing.mp4' },
        { id: 'big', image, clip: '/img/big.mp4' },
        { id: 'no-image', clip: '/img/limit.mp4' },
        { id: 'gif', image, clip: '/img/clip.gif' },
      ], publicDir)).toEqual([
        'missing: /img/missing.mp4 does not exist',
        'big: /img/big.mp4 is over 2 MB',
        'no-image: a clip needs an image',
        'gif: /img/clip.gif is not an .mp4 under /img/',
      ])
    } finally {
      rmSync(publicDir, { recursive: true, force: true })
    }
  })
})
