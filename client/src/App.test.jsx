import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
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

describe('how I work', () => {
  it('links "this site" to the portfolio repo under its new name', async () => {
    stubFetch(counterValues)
    render(<App />)

    const link = await screen.findByRole('link', { name: /this site/i })
    expect(link.getAttribute('href')).toBe('https://github.com/cadendengel/cadendengel.com')
  })
})
