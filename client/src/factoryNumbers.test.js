import { describe, it, expect } from 'vitest'
import { factoryNumbers, lastKnownNumbers } from './factoryNumbers'

const stats = (fields) => JSON.stringify({ schema: 3, as_of: '2030-01-01T00:00:00Z', merged_prs_total: 4321, projects_total: 12, ...fields })

describe('factoryNumbers', () => {
  it.each([
    [101, '100'],
    [600, '500'],
    [601, '600'],
    [637, '600'],
    [1234, '1,200'],
  ])('shows %i merged pull requests as over %s', (total, shown) => {
    expect(factoryNumbers(stats({ merged_prs_total: total })).mergedPrs).toBe(shown)
  })

  it('shows the number of projects as it is', () => {
    expect(factoryNumbers(stats({ projects_total: 8 })).projects).toBe('8')
  })

  it('shows the numbers of an old file and of any schema', () => {
    expect(factoryNumbers(stats({ as_of: '2025-01-01T00:00:00Z', schema: 99 }))).toEqual({ mergedPrs: '4,300', projects: '12' })
  })

  it.each([
    ['no file', null],
    ['an empty text', ''],
    ['cut-off JSON', '{"schema":'],
    ['JSON null', 'null'],
    ['an empty list', '[]'],
    ['a number', '637'],
    ['no merged_prs_total', stats({ merged_prs_total: undefined })],
    ['no projects_total', stats({ projects_total: undefined })],
    ['merged_prs_total 0', stats({ merged_prs_total: 0 })],
    ['merged_prs_total 100', stats({ merged_prs_total: 100 })],
    ['a negative merged_prs_total', stats({ merged_prs_total: -637 })],
    ['a fraction as merged_prs_total', stats({ merged_prs_total: 637.5 })],
    ['a text as merged_prs_total', stats({ merged_prs_total: '637' })],
    ['projects_total 0', stats({ projects_total: 0 })],
    ['projects_total 1', stats({ projects_total: 1 })],
    ['a negative projects_total', stats({ projects_total: -8 })],
    ['a fraction as projects_total', stats({ projects_total: 8.5 })],
    ['a text as projects_total', stats({ projects_total: '8' })],
  ])('gives both last known numbers for %s', (_case, text) => {
    expect(factoryNumbers(text)).toBe(lastKnownNumbers)
  })
})
