import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor, act } from '@testing-library/react'
import App, { projects } from './App'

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
  // jsdom has no IntersectionObserver: no project clip comes into view.
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  stubMatchMedia()
  // jsdom has no layout and plays no media: project clips stay out of view unless a test says otherwise.
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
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

    const { dialog } = openProject('Meal Prep Pantry')
    const texts = (selector) => [...dialog.querySelectorAll(selector)].map((el) => el.textContent)

    expect(within(dialog).getByRole('heading', { name: 'Meal Prep Pantry' })).toBeTruthy()
    expect(within(dialog).getByText('A meal builder that tracks macros and cost using real grocery store product data.')).toBeTruthy()
    expect(texts('.tech-badge')).toEqual(['React', 'Vite', 'Node.js', 'Vercel Serverless', 'MongoDB Atlas', 'Tesseract.js', 'JWT', 'Vitest', 'Playwright'])
    expect(texts('.project-features li')).toEqual([
      'Save an ingredient once, reuse it in any meal',
      'Scan a nutrition label or look up a barcode',
      'Macros per meal and per serving',
      'Tracks what each meal costs',
      'Shopping list grouped by store',
    ])
    expect(within(dialog).getByText(/^Nutrition labels come in a lot of layouts/)).toBeTruthy()
  })

  it.each([
    ['the Close details button', () => fireEvent.click(closeButton())],
    ['the Escape key', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['a click on the overlay', () => fireEvent.click(screen.getByRole('dialog').parentElement)],
  ])('closes with %s, unlocks scrolling and returns focus to the opener', async (_name, close) => {
    render(<App />)
    expect(document.body.style.overflow).toBe('')

    const { opener } = openProject('Meal Prep Pantry')
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.activeElement).toBe(closeButton())

    close()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('stays open on a click inside the panel and on other keys', () => {
    render(<App />)
    const { dialog } = openProject('Meal Prep Pantry')

    fireEvent.click(dialog)
    fireEvent.click(within(dialog).getByRole('heading', { name: 'Meal Prep Pantry' }))
    fireEvent.keyDown(document, { key: 'a' })

    expect(screen.getByRole('dialog', { name: 'Meal Prep Pantry' })).toBeTruthy()
  })

  it('wraps Tab and Shift+Tab inside the panel', () => {
    render(<App />)
    const { dialog } = openProject('Meal Prep Pantry')
    const lastLink = within(dialog).getAllByRole('link').at(-1)

    fireEvent.keyDown(closeButton(), { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(lastLink)

    fireEvent.keyDown(lastLink, { key: 'Tab' })
    expect(document.activeElement).toBe(closeButton())
  })

  it('has no Links section for a project with no links', () => {
    render(<App />)
    const { dialog } = openProject('Haystack')

    expect(within(dialog).getByRole('heading', { name: 'Challenge' })).toBeTruthy()
    expect(within(dialog).queryByRole('heading', { name: 'Links' })).toBeNull()
    expect(within(dialog).queryAllByRole('link')).toHaveLength(0)
  })

  const techStackSection = (dialog) => within(dialog).getByRole('heading', { name: 'Tech Stack' }).parentElement

  it("shows the project's picture in the pop-up", () => {
    render(<App page="projects" />)
    const { dialog } = openProject('Visionary')
    const images = dialog.querySelectorAll('img')

    expect(images).toHaveLength(1)
    expect(images[0].getAttribute('src')).toBe('/img/visionary-preview.jpg')
    expect(images[0].getAttribute('width')).toBe('720')
    expect(images[0].getAttribute('height')).toBe('812')
    expect(images[0].previousElementSibling).toBe(dialog.querySelector('.modal-summary'))
    expect(images[0].nextElementSibling).toBe(techStackSection(dialog))
    expect(document.activeElement).toBe(closeButton())
  })

  it('has no picture for a project without one', () => {
    render(<App page="projects" />)
    const { dialog } = openProject('MLE Healthcare Extension')

    expect(dialog.querySelector('img, video')).toBeNull()
    expect(dialog.querySelector('.modal-summary').nextElementSibling).toBe(techStackSection(dialog))
  })

  // Visionary is the only project with a still picture, so its imageAlt is taken away to see the fallback.
  it.each([
    ['its imageAlt', true, 'Pan/tilt camera and laser mount wired to a breadboard and an Arduino on a table'],
    ['its title when it has no imageAlt', false, 'Visionary screenshot'],
  ])('describes a picture on the card and in the pop-up with %s', (_name, hasAlt, alt) => {
    const visionary = projects.find((project) => project.id === 'visionary')
    const { imageAlt } = visionary
    if (!hasAlt) delete visionary.imageAlt
    try {
      render(<App page="projects" />)
      const card = screen.getByRole('button', { name: 'View details for Visionary' }).closest('article')
      const { dialog } = openProject('Visionary')

      expect(card.querySelector('img').getAttribute('alt')).toBe(alt)
      expect(dialog.querySelector('img').getAttribute('alt')).toBe(alt)
    } finally {
      visionary.imageAlt = imageAlt
    }
  })

  it('hides a picture that fails to load', () => {
    render(<App page="projects" />)
    const { dialog } = openProject('Visionary')
    const image = dialog.querySelector('img')

    fireEvent.error(image)

    expect(image.style.display).toBe('none')
    expect(within(dialog).getByRole('heading', { name: 'Visionary' })).toBeTruthy()
    expect(dialog.querySelector('.modal-summary')).toBeTruthy()
    expect(techStackSection(dialog)).toBeTruthy()
  })
})

describe('project clip', () => {
  const haystack = projects.find((project) => project.id === 'haystack')
  const original = { ...haystack }
  const PICTURE = '/img/made-up.jpg'
  const CLIP = '/img/made-up.mp4'
  let observers
  let play
  let running

  // jsdom has no layout: say by hand which clip is in view.
  const setInView = (video, isIntersecting) => act(() => {
    observers.filter((o) => o.targets.has(video)).forEach((o) => o.callback([{ target: video, isIntersecting }]))
  })
  const haystackCard = () => document.getElementById('project-haystack')
  const isPlaying = (video) => running.has(video)
  const clipIn = (root) => root.querySelector('video')
  const clipButton = (root, action) => within(root).queryByRole('button', { name: `${action} all clips` })

  beforeEach(() => {
    Object.assign(haystack, { image: PICTURE, imageWidth: 960, imageHeight: 540, imageAlt: 'A made-up clip', clip: CLIP })
    stubMatchMedia({ reduce: false })
    observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback) {
        this.callback = callback
        this.targets = new Set()
        observers.push(this)
      }
      observe(target) { this.targets.add(target) }
      disconnect() { this.targets.clear() }
    })
    // jsdom does not play media: keep only the state and the events.
    running = new WeakSet()
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function () {
      if (!running.has(this)) {
        running.add(this)
        fireEvent.play(this)
      }
      return Promise.resolve()
    })
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function () {
      if (running.delete(this)) fireEvent.pause(this)
    })
  })

  afterEach(() => {
    cleanup()
    for (const key of Object.keys(haystack)) delete haystack[key]
    Object.assign(haystack, original)
  })

  it('is a muted, looping, inline video with the picture as poster, only on cards with a clip', () => {
    render(<App page="projects" />)
    const video = clipIn(haystackCard())

    expect([...document.querySelectorAll('video')].map((el) => el.closest('article').id).sort())
      .toEqual(projects.filter((project) => project.clip).map((project) => `project-${project.id}`).sort())
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(video.hasAttribute('playsinline')).toBe(true)
    expect(video.getAttribute('preload')).toBe('none')
    expect(video.getAttribute('poster')).toBe(PICTURE)
    expect(video.getAttribute('width')).toBe('960')
    expect(video.getAttribute('height')).toBe('540')
    expect(video.getAttribute('aria-label')).toBe('A made-up clip')
    expect(haystackCard().querySelector('img')).toBeNull()
  })

  it('has a 28 px symbol and a fade only where there is a clip', () => {
    render(<App page="projects" />)

    for (const card of document.querySelectorAll('article')) {
      const hasClip = card.querySelector('video') !== null
      expect(card.querySelectorAll('.clip-toggle')).toHaveLength(hasClip ? 1 : 0)
      expect(card.querySelectorAll('.clip-fade')).toHaveLength(hasClip ? 1 : 0)
    }
    const symbol = clipButton(haystackCard(), 'Pause').querySelector('svg')
    expect([symbol.getAttribute('width'), symbol.getAttribute('height')]).toEqual(['28', '28'])
    // The stylesheet reaches the fade from the focused button, and it is not spoken.
    const fade = clipButton(haystackCard(), 'Pause').nextElementSibling
    expect(fade.className).toBe('clip-fade')
    expect(fade.getAttribute('aria-hidden')).toBe('true')
  })

  it('names no file before it is in view, plays in view and stops out of view', () => {
    render(<App />)
    const video = clipIn(haystackCard())
    expect(video.hasAttribute('src')).toBe(false)
    expect(play).not.toHaveBeenCalled()

    setInView(video, true)
    expect(video.getAttribute('src')).toBe(CLIP)
    expect(clipButton(haystackCard(), 'Pause')).toBeTruthy()

    expect(isPlaying(video)).toBe(true)

    setInView(video, false)
    expect(isPlaying(video)).toBe(false)

    setInView(video, true)
    expect(isPlaying(video)).toBe(true)
  })

  it('pauses and starts with the button without opening the pop-up, and stays paused after scrolling', () => {
    render(<App />)
    const video = clipIn(haystackCard())
    setInView(video, true)

    fireEvent.click(clipButton(haystackCard(), 'Pause'))
    expect(clipButton(haystackCard(), 'Play')).toBeTruthy()
    setInView(video, false)
    setInView(video, true)
    expect(clipButton(haystackCard(), 'Play')).toBeTruthy()

    fireEvent.click(clipButton(haystackCard(), 'Play'))
    expect(clipButton(haystackCard(), 'Pause')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(video)
    expect(screen.getByRole('dialog', { name: 'Haystack' })).toBeTruthy()
  })

  it('starts by itself with reduced motion too', () => {
    stubMatchMedia({ reduce: true })
    render(<App />)
    const video = clipIn(haystackCard())

    setInView(video, true)
    expect(video.getAttribute('src')).toBe(CLIP)
    expect(isPlaying(video)).toBe(true)
    expect(clipButton(haystackCard(), 'Pause')).toBeTruthy()
  })

  describe('when the browser refuses the start', () => {
    const refuse = () => play.mockImplementationOnce(() => Promise.reject(new DOMException('Not allowed', 'NotAllowedError')))

    it.each([
      ['tap', () => fireEvent.touchEnd(document.body)],
      ['click', () => fireEvent.click(document.body)],
      ['key press', () => fireEvent.keyDown(document.body, { key: 'a' })],
      ['return to the page', () => fireEvent(document, new Event('visibilitychange'))],
    ])('shows Play, then starts at the first %s anywhere', async (_, action) => {
      refuse()
      render(<App />)
      const video = clipIn(haystackCard())

      setInView(video, true)
      await act(async () => {})
      expect(isPlaying(video)).toBe(false)
      expect(clipButton(haystackCard(), 'Play')).toBeTruthy()

      action()
      expect(isPlaying(video)).toBe(true)
      expect(clipButton(haystackCard(), 'Pause')).toBeTruthy()

      // Started: later actions leave it alone.
      const calls = play.mock.calls.length
      action()
      expect(play).toHaveBeenCalledTimes(calls)
    })

    it('starts every clip with one press on a button', async () => {
      refuse()
      refuse()
      render(<App page="projects" />)
      const [first, second] = [...document.querySelectorAll('video')]
      setInView(first, true)
      setInView(second, true)
      await act(async () => {})

      const button = clipButton(first.closest('article'), 'Play')
      fireEvent.touchEnd(button)
      fireEvent.click(button)
      expect([first, second].map(isPlaying)).toEqual([true, true])
      expect(screen.queryAllByRole('button', { name: 'Play all clips' })).toEqual([])
    })

    it('stays stopped after the visitor paused the clips', async () => {
      refuse()
      render(<App page="projects" />)
      const [first, second] = [...document.querySelectorAll('video')]
      setInView(first, true)
      setInView(second, true)
      await act(async () => {})

      fireEvent.click(clipButton(second.closest('article'), 'Pause'))
      fireEvent.touchEnd(document.body)
      fireEvent.keyDown(document.body, { key: 'a' })
      expect([first, second].map(isPlaying)).toEqual([false, false])
    })
  })

  it('shows Play when the browser stops the clip by itself', () => {
    render(<App />)
    const video = clipIn(haystackCard())
    setInView(video, true)

    act(() => video.pause())
    expect(clipButton(haystackCard(), 'Play')).toBeTruthy()
    fireEvent.click(clipButton(haystackCard(), 'Play'))
    expect(isPlaying(video)).toBe(true)
  })

  it('pauses every clip with one press and starts them all with another', () => {
    render(<App page="projects" />)
    const videos = [...document.querySelectorAll('video')]
    const [first, second, later] = videos
    const named = (name) => screen.queryAllByRole('button', { name }).length
    setInView(first, true)
    setInView(second, true)

    fireEvent.click(clipButton(first.closest('article'), 'Pause'))
    expect([first, second].map(isPlaying)).toEqual([false, false])
    expect([named('Play all clips'), named('Pause all clips')]).toEqual([videos.length, 0])

    // A clip that comes into view later stays paused.
    setInView(later, true)
    expect(isPlaying(later)).toBe(false)

    // Any button starts them all, not only the one that paused them.
    fireEvent.click(clipButton(later.closest('article'), 'Play'))
    expect([first, second, later].map(isPlaying)).toEqual([true, true, true])
    expect([named('Play all clips'), named('Pause all clips')]).toEqual([0, videos.length])
  })

  it('plays in the pop-up while the clip on the card is stopped, and shares one pause with it', () => {
    render(<App />)
    const cardVideo = clipIn(haystackCard())
    setInView(cardVideo, true)
    let { dialog } = openProject('Haystack')
    let video = clipIn(dialog)

    expect(isPlaying(cardVideo)).toBe(false)
    expect(video.getAttribute('poster')).toBe(PICTURE)
    expect(video.hasAttribute('src')).toBe(false)
    setInView(video, true)
    expect(video.getAttribute('src')).toBe(CLIP)

    // Haystack has no links, so the clip's button is the last stop.
    const button = clipButton(dialog, 'Pause')
    button.focus()
    fireEvent.keyDown(button, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close details' }))

    fireEvent.click(button)
    expect(clipButton(dialog, 'Play')).toBeTruthy()

    // The pause outlives the pop-up, and holds in the next one.
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(isPlaying(cardVideo)).toBe(false)
    expect(clipButton(haystackCard(), 'Play')).toBeTruthy()

    ;({ dialog } = openProject('Haystack'))
    video = clipIn(dialog)
    setInView(video, true)
    expect(isPlaying(video)).toBe(false)

    fireEvent.click(clipButton(dialog, 'Play'))
    expect(isPlaying(video)).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(isPlaying(cardVideo)).toBe(true)
  })

  it('shows the still picture when the clip fails, and keeps the focus in place', () => {
    render(<App />)
    const { dialog } = openProject('Haystack')

    for (const [root, focusName] of [[haystackCard(), 'View details for Haystack'], [dialog, 'Close details']]) {
      clipButton(root, 'Pause').focus()
      fireEvent.error(clipIn(root))

      expect(clipIn(root)).toBeNull()
      expect(root.querySelector('.clip-toggle')).toBeNull()
      expect(root.querySelector('.clip-fade')).toBeNull()
      expect(root.querySelector('img').getAttribute('src')).toBe(PICTURE)
      expect(root.querySelector('img').getAttribute('alt')).toBe('A made-up clip')
      expect(document.activeElement).toBe(within(root).getByRole('button', { name: focusName }))
    }
  })

  it('ignores a clip without a picture', () => {
    delete haystack.image
    render(<App />)
    const { dialog } = openProject('Haystack')

    expect(clipIn(haystackCard())).toBeNull()
    expect(clipIn(dialog)).toBeNull()
    expect(haystackCard().querySelector('.project-image-placeholder').textContent).toBe('Haystack')
    expect(dialog.querySelector('.modal-clip')).toBeNull()
  })
})

describe('theme switch', () => {
  const pageTheme = () => document.documentElement.getAttribute('data-theme')
  const themeButton = () => screen.getByRole('button', { name: /^Switch to (dark|light) mode$/ })

  it.each([
    { name: 'a saved dark choice on a light system', saved: 'dark', systemDark: false, expected: 'dark' },
    { name: 'a saved light choice on a dark system', saved: 'light', systemDark: true, expected: 'light' },
    { name: 'a dark system when nothing is saved', saved: null, systemDark: true, expected: 'dark' },
    { name: 'a light system when nothing is saved', saved: null, systemDark: false, expected: 'light' },
    { name: 'a dark system when the saved value is unknown', saved: 'purple', systemDark: true, expected: 'dark' },
  ])('starts from $name and switches', ({ saved, systemDark, expected }) => {
    if (saved) localStorage.setItem('theme', saved)
    stubMatchMedia({ dark: systemDark })
    const other = expected === 'dark' ? 'light' : 'dark'
    render(<App />)

    expect(pageTheme()).toBe(expected)
    expect(themeButton().getAttribute('aria-label')).toBe(`Switch to ${other} mode`)

    fireEvent.click(themeButton())
    expect(pageTheme()).toBe(other)
    expect(themeButton().getAttribute('aria-label')).toBe(`Switch to ${expected} mode`)
    expect(themeButton().textContent).toBe(expected === 'dark' ? 'Dark Mode' : 'Light Mode')
    expect(localStorage.getItem('theme')).toBe(other)
  })

  it('renders in the system theme and still switches when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('Storage is blocked', 'SecurityError')
    }
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    stubMatchMedia({ dark: true })
    render(<App />)

    expect(pageTheme()).toBe('dark')
    fireEvent.click(themeButton())
    expect(pageTheme()).toBe('light')
    expect(getItem).toHaveBeenCalledWith('theme')
    expect(setItem).toHaveBeenCalledWith('theme', 'light')
  })
})

describe('links', () => {
  const hrefOf = (name) => screen.getByRole('link', { name }).getAttribute('href')

  // jsdom has no layout: put one element at a known place on a long page.
  const placeAt = (element, top) => {
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(5000)
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ top, height: 0 })
  }

  it('point to LinkedIn, GitHub, email, the resume and the main content', () => {
    render(<App />)

    expect(hrefOf('LinkedIn')).toBe('https://linkedin.com/in/cadendengel')
    expect(hrefOf('GitHub')).toBe('https://github.com/cadendengel')
    expect(hrefOf('caden.d.dengel@gmail.com')).toBe('mailto:caden.d.dengel@gmail.com')
    expect(hrefOf(/Resume/)).toBe('/img/Caden_Dengel_Resume.pdf')
    expect(hrefOf('Skip to main content')).toBe('#main-content')
    expect(document.getElementById('main-content')).toBeTruthy()
  })

  it('are safe when they open a new tab, in the page and in a pop-up', () => {
    render(<App />)
    const { dialog } = openProject('Meal Prep Pantry')
    const newTabLinks = [...document.querySelectorAll('a[target="_blank"]')]

    expect(newTabLinks.some((link) => dialog.contains(link))).toBe(true)
    expect(newTabLinks.some((link) => !dialog.contains(link))).toBe(true)
    for (const link of newTabLinks) {
      expect(link.rel, link.href).toMatch(/\b(noreferrer|noopener)\b/)
    }
  })

  it('match the project in its pop-up', () => {
    render(<App />)
    const { dialog } = openProject('Meal Prep Pantry')

    expect(within(dialog).getByRole('link', { name: /Live Demo/ }).getAttribute('href')).toBe('https://meal-prep-pantry.vercel.app/')
    expect(within(dialog).getByRole('link', { name: /GitHub/ }).getAttribute('href')).toBe('https://github.com/cadendengel/meal-prep-pantry/')
  })

  it.each(['FiberSync', 'Visionary', 'MLE Healthcare Extension'])('open the pop-up of %s, which has no card, from How I Work and take the focus back', async (title) => {
    render(<App />)
    expect(screen.queryByRole('button', { name: `View details for ${title}` })).toBeNull()
    const howIWork = screen.getByRole('heading', { name: 'How I Work' }).closest('section')
    const link = within(howIWork).getByRole('link', { name: title })

    link.focus()
    fireEvent.click(link)
    expect(screen.getByRole('dialog', { name: title })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(link))
  })

  it('scroll to the projects with View My Work', () => {
    render(<App />)
    placeAt(screen.getByRole('heading', { name: 'Projects' }), 600)

    fireEvent.click(screen.getByRole('link', { name: 'View My Work' }))
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith(0, 600)
  })

  it('scroll to the contact section with Get In Touch, then point at the email', async () => {
    render(<App />)
    placeAt(document.getElementById('contact'), 900)
    expect(screen.queryByText('Send me an email here!')).toBeNull()

    fireEvent.click(screen.getByRole('link', { name: 'Get In Touch' }))
    expect(await screen.findByText('Send me an email here!')).toBeTruthy()
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith(0, 900)
  })

  it('scroll in steps when reduced motion is off', async () => {
    stubMatchMedia({ reduce: false })
    render(<App />)
    placeAt(document.getElementById('contact'), 900)
    // Each frame reports 400 ms more than the last, so the 1000 ms scroll lands in a few frames.
    let frames = 0
    vi.stubGlobal('requestAnimationFrame', (callback) => setTimeout(() => {
      frames += 1
      callback(performance.now() + frames * 400)
    }, 0))

    fireEvent.click(screen.getByRole('link', { name: 'Get In Touch' }))
    expect(await screen.findByText('Send me an email here!')).toBeTruthy()

    const positions = window.scrollTo.mock.calls.map(([, y]) => y)
    expect(positions.length).toBeGreaterThan(1)
    expect(positions[0]).toBeGreaterThan(0)
    expect(positions[0]).toBeLessThan(900)
    expect(positions.at(-1)).toBe(900)
  })
})
