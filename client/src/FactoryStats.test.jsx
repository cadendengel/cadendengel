import { StrictMode } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react'
import App from './App'
import FactoryStats from './FactoryStats'

const FILE = {
  schema: 3,
  as_of: '2026-12-27T11:45:14Z',
  since: '2026-12-12',
  merged_prs_total: 2022,
  best_week_merged_prs: 1637,
  best_day_merged_prs: 171,
  features_built_total: 382,
  cards_finished_total: 2069,
  projects_total: 7,
  machines_last_30_days: 2,
  median_minutes_start_to_done: 55,
  median_sample: 2007,
  qa_first_try_percent_7_days: 95,
  tests_on_main: 4289,
}
const SHOWN_COUNTS = [
  'best_week_merged_prs', 'best_day_merged_prs', 'features_built_total', 'projects_total',
  'machines_last_30_days', 'qa_first_try_percent_7_days',
]

const without = (field) => Object.fromEntries(Object.entries(FILE).filter(([key]) => key !== field))
const okJson = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) })
const never = () => new Promise(() => {})
const networkError = () => Promise.reject(new TypeError('Failed to fetch'))
const counterValues = (url) => okJson({ value: url.includes('website-page-loads') ? 12340 : 5670 })

// One answer for the factory file, one for the visit counter
const stubFetch = (stats, counter = counterValues) => {
  const fetchMock = vi.fn((url) => (url === '/stats.json' ? stats(url) : counter(url)))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const section = () => document.getElementById('software-factory')
const isLoading = () => section().classList.contains('factory-stats-loading')
const loaded = () => waitFor(() => expect(isLoading()).toBe(false))
const gone = () => waitFor(() => expect(section()).toBeNull())
const flush = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
const pairs = () => [...section().querySelectorAll('.factory-stats-value')]
  .map((el) => [el.textContent, el.nextElementSibling.textContent])
const bottom = () => [...section().querySelectorAll('.factory-stats-bottom p')].map((el) => el.textContent)

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  delete window.__cadendengelPortfolioRawLoadCounted__
  // jsdom has none of these three; a project with a clip needs them all.
  vi.stubGlobal('matchMedia', vi.fn((query) => ({ matches: false, media: query })))
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the numbers', () => {
  it('shows the approved numbers of the file with their labels, and nothing else', async () => {
    stubFetch(() => okJson(FILE))
    render(<FactoryStats />)
    await loaded()

    expect(screen.getByRole('heading', { name: 'My Software Factory', level: 3 })).toBeTruthy()
    expect(screen.getByText("This is the coolest thing I've built. It's capable of planning, building, testing, shipping, and much more.")).toBeTruthy()
    const big = section().querySelector('.factory-stats-big')
    expect([big.textContent, big.nextElementSibling.textContent]).toEqual(['1,637', 'pull requests merged in my best week'])
    expect(pairs()).toEqual([
      ['171', 'pull requests merged in my best day'],
      ['under 30 min', 'task length, the median on the projects it builds'],
      ['95%', 'of tasks passed QA first try, last 7 days'],
      ['382', 'new features built'],
    ])
    expect(bottom()).toEqual([
      '7 projects side by side, 2 PCs in the last 30 days',
      'Since Dec 12, 2026. Numbers last updated Dec 27, 2026.',
    ])
    expect(section().textContent).not.toMatch(/55|2,?022|2,?069|2,?007|4,?289/)
  })

  it('uses the singular for one project and one PC', async () => {
    stubFetch(() => okJson({ ...FILE, projects_total: 1, machines_last_30_days: 1 }))
    render(<FactoryStats />)
    await loaded()

    expect(bottom()[0]).toBe('1 project side by side, 1 PC in the last 30 days')
  })

  it('shows the dates in UTC', async () => {
    stubFetch(() => okJson({ ...FILE, since: '2026-12-12T00:00:00Z', as_of: '2026-12-31T23:59:59Z' }))
    render(<FactoryStats />)
    await loaded()

    expect(bottom()[1]).toBe('Since Dec 12, 2026. Numbers last updated Dec 31, 2026.')
  })

  it.each(['tests_on_main', 'median_minutes_start_to_done', 'merged_prs_total'])('still shows without %s, which is not shown', async (field) => {
    stubFetch(() => okJson(without(field)))
    render(<FactoryStats />)
    await loaded()

    expect(screen.getByText('1,637')).toBeTruthy()
  })
})

describe('an unusable file', () => {
  const answers = [
    ['a network error', networkError],
    ['status 404', () => Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve(FILE) })],
    ['text that is not JSON', () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('Unexpected token')) })],
    ['JSON null', () => okJson(null)],
    ...[2, 4, '3', undefined].map((schema) => [`schema ${JSON.stringify(schema)}`, () => okJson({ ...FILE, schema })]),
    ...SHOWN_COUNTS.flatMap((field) => [
      [`${field} missing`, () => okJson(without(field))],
      ...[String(FILE[field]), 0, -1, 1.5].map((value) => [`${field} ${JSON.stringify(value)}`, () => okJson({ ...FILE, [field]: value })]),
    ]),
    ['a QA percentage of 101', () => okJson({ ...FILE, qa_first_try_percent_7_days: 101 })],
    ...['since', 'as_of'].flatMap((field) => [
      [`${field} missing`, () => okJson(without(field))],
      ...['', 'hello 5', '2026-13-01', '2026-02-30', '2026-12-27T99:00:00Z', 1_800_000_000_000, null].map((value) => [
        `${field} ${JSON.stringify(value)}`, () => okJson({ ...FILE, [field]: value }),
      ]),
    ]),
  ]

  it.each(answers)('hides the section: %s', async (_name, answer) => {
    stubFetch(answer)
    const { container } = render(<FactoryStats />)
    expect(section()).toBeTruthy()

    await gone()
    expect(container.innerHTML).toBe('')
  })

  it('lets About Me follow Projects', async () => {
    stubFetch(networkError)
    render(<App />)
    await gone()

    expect(document.getElementById('projects').nextElementSibling).toBe(document.querySelector('section.about'))
  })
})

describe('while the file loads', () => {
  it('keeps the space with the same markup, hidden from screen readers, until the numbers arrive', async () => {
    let answer
    stubFetch(() => new Promise((resolve) => { answer = resolve }))
    render(<FactoryStats />)
    const shape = () => [...section().querySelectorAll('*')].map((el) => `${el.tagName}.${el.className}`)
    const before = shape()

    expect(isLoading()).toBe(true)
    expect(section().getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('heading')).toBeNull()

    await act(async () => answer(await okJson(FILE)))
    expect(isLoading()).toBe(false)
    expect(section().hasAttribute('aria-hidden')).toBe(false)
    expect(shape()).toEqual(before)
  })

  it.each([
    ['the answer', never],
    ['the body', () => Promise.resolve({ ok: true, status: 200, json: never })],
  ])('gives up after 8 seconds without %s', async (_name, answer) => {
    vi.useFakeTimers()
    const fetchMock = stubFetch(answer)
    render(<FactoryStats />)

    await flush(7999)
    expect(isLoading()).toBe(true)
    await flush(1)
    expect(section()).toBeNull()
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true)
  })

  it('keeps the numbers after 8 seconds, and ignores an answer that comes later', async () => {
    vi.useFakeTimers()
    stubFetch(() => okJson(FILE))
    render(<FactoryStats />)
    await flush(20_000)
    expect(isLoading()).toBe(false)
    cleanup()

    stubFetch(() => new Promise((resolve) => { setTimeout(() => resolve(okJson(FILE)), 9000) }))
    render(<FactoryStats />)
    await flush(20_000)
    expect(section()).toBeNull()
  })

  it('stops the request and its timer when it unmounts', () => {
    vi.useFakeTimers()
    const fetchMock = stubFetch(never)
    const { unmount } = render(<FactoryStats />)
    unmount()

    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('still shows the numbers when StrictMode runs the effect twice', async () => {
    stubFetch(() => okJson(FILE))
    const abortable = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn((url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      setTimeout(() => resolve(abortable(url)), 5)
    })))
    render(<StrictMode><FactoryStats /></StrictMode>)
    await loaded()

    expect(screen.getByText('1,637')).toBeTruthy()
  })
})

describe('coming back to the tab', () => {
  const HOUR = 60 * 60 * 1000
  const NEWER = { ...FILE, best_week_merged_prs: 1702, as_of: '2026-12-30T11:45:14Z' }
  const NEWER_DATES = 'Since Dec 12, 2026. Numbers last updated Dec 30, 2026.'

  const turn = (state) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
    return act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
  }
  const comeBackAfter = async (ms) => {
    await turn('hidden')
    await flush(ms)
    await turn('visible')
    await flush()
  }
  const big = () => section().querySelector('.factory-stats-big').textContent
  const open = async () => {
    vi.useFakeTimers()
    const fetchMock = stubFetch(() => okJson(FILE))
    const view = render(<FactoryStats />)
    await flush()
    expect(big()).toBe('1,637')
    return { fetchMock, ...view }
  }
  const answerNext = (fetchMock, answer) => fetchMock.mockImplementationOnce(answer)

  it('asks the server every time whether there is a newer file', async () => {
    const { fetchMock } = await open()
    await comeBackAfter(HOUR + 1)

    expect(fetchMock.mock.calls.map(([url, options]) => [url, options.cache]))
      .toEqual([['/stats.json', 'no-cache'], ['/stats.json', 'no-cache']])
  })

  it('shows the new numbers and date in the same elements after more than an hour', async () => {
    const { fetchMock } = await open()
    const elements = [...section().querySelectorAll('*')]
    answerNext(fetchMock, () => okJson(NEWER))
    await comeBackAfter(HOUR + 1)

    expect(big()).toBe('1,702')
    expect(bottom()[1]).toBe(NEWER_DATES)
    expect(isLoading()).toBe(false)
    expect([...section().querySelectorAll('*')]).toEqual(elements)
  })

  it('loads nothing when someone comes back within an hour', async () => {
    const { fetchMock } = await open()
    await comeBackAfter(HOUR / 2)
    await comeBackAfter(HOUR / 2)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('loads nothing and runs no timer while the tab is in the background', async () => {
    const { fetchMock } = await open()
    await turn('hidden')

    expect(vi.getTimerCount()).toBe(0)
    await flush(24 * HOUR)
    await turn('hidden')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('counts the hour from the last load', async () => {
    const { fetchMock } = await open()
    await comeBackAfter(HOUR + 1)
    await comeBackAfter(HOUR)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await comeBackAfter(1)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['a network error', networkError],
    ['status 404', () => Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve(NEWER) })],
    ['text that is not JSON', () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('Unexpected token')) })],
    ['an unusable file', () => okJson({ ...NEWER, schema: 4 })],
    ['no answer', never],
  ])('keeps the old numbers as they are after %s, and tries again next time', async (_name, answer) => {
    const { fetchMock } = await open()
    const before = section().outerHTML
    answerNext(fetchMock, answer)
    await comeBackAfter(HOUR + 1)
    await flush(20_000)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(section().outerHTML).toBe(before)

    answerNext(fetchMock, () => okJson(NEWER))
    await comeBackAfter(0)
    expect(big()).toBe('1,702')
  })

  it('stops a load that is still waiting when the next one starts', async () => {
    const { fetchMock } = await open()
    answerNext(fetchMock, never)
    await comeBackAfter(HOUR + 1)
    await comeBackAfter(0)

    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(true)
    expect(fetchMock.mock.calls[2][1].signal.aborted).toBe(false)
  })

  it('does not bring back a section whose first load failed', async () => {
    vi.useFakeTimers()
    const fetchMock = stubFetch(networkError)
    render(<FactoryStats />)
    await flush()
    await comeBackAfter(HOUR + 1)

    expect(section()).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('stops listening and stops the load when it unmounts', async () => {
    const { fetchMock, unmount } = await open()
    answerNext(fetchMock, never)
    await comeBackAfter(HOUR + 1)
    unmount()
    await comeBackAfter(HOUR + 1)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(true)
  })
})

describe('on the page', () => {
  it('is between Projects and About Me, also with a pop-up open, and loads the file once', async () => {
    const fetchMock = stubFetch(() => okJson(FILE))
    render(<App />)
    expect(document.getElementById('projects').nextElementSibling).toBe(section())
    expect(section().nextElementSibling).toBe(document.querySelector('section.about'))
    await loaded()

    fireEvent.click(screen.getByRole('button', { name: 'View details for Haystack' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
    expect(isLoading()).toBe(false)
    const urls = fetchMock.mock.calls.map(([url]) => url)
    expect(urls.filter((url) => url === '/stats.json')).toHaveLength(1)
    expect(urls.filter((url) => url.startsWith('/api/counter/'))).toHaveLength(2)
    expect(urls).toHaveLength(3)
  })

  it('is not on the page with every project, which makes no request', () => {
    const fetchMock = stubFetch(() => okJson(FILE))
    render(<App page="projects" />)

    expect(section()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows its numbers when the counter fails', async () => {
    stubFetch(() => okJson(FILE), networkError)
    render(<App />)

    expect(await screen.findByText('Portfolio Snapshot')).toBeTruthy()
    await loaded()
    expect(screen.getByText('1,637')).toBeTruthy()
  })

  it('shows its numbers while the counter never answers', async () => {
    stubFetch(() => okJson(FILE), never)
    render(<App />)
    await loaded()

    expect(screen.getByText('1,637')).toBeTruthy()
    expect(screen.getAllByText('Loading...')).toHaveLength(2)
  })

  it.each([['fails', networkError], ['never answers', never]])('leaves the traffic card its values when the file %s', async (_name, answer) => {
    stubFetch(answer)
    render(<App />)

    expect(await screen.findByText((12340).toLocaleString())).toBeTruthy()
    expect(screen.getByText((5670).toLocaleString())).toBeTruthy()
    expect(screen.getByText('Website Traffic')).toBeTruthy()
  })
})
