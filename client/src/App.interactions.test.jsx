import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import App from './App'

// jsdom has no matchMedia: answer the two queries the page asks.
const stubMatchMedia = ({ dark = false, reduce = true } = {}) => {
  const answers = {
    '(prefers-color-scheme: dark)': dark,
    '(prefers-reduced-motion: reduce)': reduce,
  }
  vi.stubGlobal('matchMedia', vi.fn((query) => ({ matches: answers[query] ?? false, media: query })))
}

const resetState = () => {
  localStorage.clear()
  sessionStorage.clear()
  delete window.__cadendengelPortfolioRawLoadCounted__
  document.documentElement.removeAttribute('data-theme')
}

const openProject = (title) => {
  const opener = screen.getByRole('button', { name: `View details for ${title}` })
  opener.focus()
  fireEvent.click(opener)
  return { opener, dialog: screen.getByRole('dialog', { name: title }) }
}

beforeEach(() => {
  resetState()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ value: 1 }) })))
  vi.stubGlobal('scrollTo', vi.fn())
  stubMatchMedia()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetState()
})

describe('project pop-up', () => {
  const closeButton = () => screen.getByRole('button', { name: 'Close details' })

  it('opens from View details and shows the project', () => {
    render(<App />)
    expect(screen.queryByRole('dialog')).toBeNull()

    const { dialog } = openProject('FiberSync')
    const texts = (selector) => [...dialog.querySelectorAll(selector)].map((el) => el.textContent)

    expect(within(dialog).getByRole('heading', { name: 'FiberSync' })).toBeTruthy()
    expect(within(dialog).getByText('A real-time chat app with channels and DMs. Built with two and a half classmates.')).toBeTruthy()
    expect(texts('.tech-badge')).toEqual(['React', 'Python', 'Flask', 'Socket.IO', 'MongoDB', 'Firebase Hosting', 'Render', 'Jest', 'Pytest'])
    expect(texts('.project-features li')).toEqual([
      'Messages show up for everyone in real time',
      'Channels and DMs',
      'Salted, hashed passwords',
      'Tests on the frontend and backend',
    ])
    expect(within(dialog).getByText(/^We started with regular API calls and moved to WebSockets/)).toBeTruthy()
  })

  it.each([
    ['the Close details button', () => fireEvent.click(closeButton())],
    ['the Escape key', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['a click on the overlay', () => fireEvent.click(screen.getByRole('dialog').parentElement)],
  ])('closes with %s, unlocks scrolling and returns focus to the opener', async (_name, close) => {
    render(<App />)
    expect(document.body.style.overflow).toBe('')

    const { opener } = openProject('FiberSync')
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.activeElement).toBe(closeButton())

    close()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('stays open on a click inside the panel and on other keys', () => {
    render(<App />)
    const { dialog } = openProject('FiberSync')

    fireEvent.click(dialog)
    fireEvent.click(within(dialog).getByRole('heading', { name: 'FiberSync' }))
    fireEvent.keyDown(document, { key: 'a' })

    expect(screen.getByRole('dialog', { name: 'FiberSync' })).toBeTruthy()
  })

  it('wraps Tab and Shift+Tab inside the panel', () => {
    render(<App />)
    const { dialog } = openProject('FiberSync')
    const lastLink = within(dialog).getAllByRole('link').at(-1)

    fireEvent.keyDown(closeButton(), { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(lastLink)

    fireEvent.keyDown(lastLink, { key: 'Tab' })
    expect(document.activeElement).toBe(closeButton())
  })

  it('has no Links section for a project with no links', () => {
    render(<App />)
    const { dialog } = openProject('Sonar')

    expect(within(dialog).getByRole('heading', { name: 'Challenge' })).toBeTruthy()
    expect(within(dialog).queryByRole('heading', { name: 'Links' })).toBeNull()
    expect(within(dialog).queryAllByRole('link')).toHaveLength(0)
  })
})
