import { describe, it, expect } from 'vitest'
import { pickHomepageProjects } from './homepageProjects'

const makeProjects = (total) => Array.from({ length: total }, (_, i) => ({ id: `project-${i + 1}` }))

describe('pickHomepageProjects with a count of 5', () => {
  it.each([
    [8, 5, true],
    [7, 5, true],
    [6, 6, false],
    [5, 5, false],
    [0, 0, false],
  ])('of %i projects shows the first %i, link card: %s', (total, shownCount, showLinkCard) => {
    const projects = makeProjects(total)

    expect(pickHomepageProjects(projects, 5)).toEqual({ shown: projects.slice(0, shownCount), showLinkCard })
    expect(projects).toEqual(makeProjects(total))
  })
})
