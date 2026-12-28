// Turns the parsed /stats.json into the texts of the 'My Software Factory' section, or returns null
// when the file cannot be used. Only the fields shown are checked.

const isCount = (value) => Number.isInteger(value) && value > 0

const ISO_DATE = /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/

// Date.parse alone is not enough: browsers also read texts like 'hello 5', and February 30 as March 2.
const isDate = (value) => {
  const day = typeof value === 'string' && ISO_DATE.exec(value)?.[1]
  if (!day || Number.isNaN(Date.parse(value))) return false
  const midnight = new Date(`${day}T00:00:00Z`)
  return !Number.isNaN(midnight.getTime()) && midnight.toISOString().startsWith(day)
}

const formatNumber = (value) => value.toLocaleString('en-US')

const formatDate = (value) => new Date(value).toLocaleDateString('en-US', {
  timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric',
})

const formatCount = (value, noun) => `${formatNumber(value)} ${noun}${value === 1 ? '' : 's'}`

export function publicStats(data) {
  if (data?.schema !== 3) return null

  const {
    best_week_merged_prs: bestWeek,
    best_day_merged_prs: bestDay,
    features_built_total: features,
    projects_total: projects,
    machines_last_30_days: machines,
    qa_first_try_percent_7_days: qaPercent,
    since,
    as_of: asOf,
  } = data

  if (![bestWeek, bestDay, features, projects, machines, qaPercent].every(isCount)) return null
  if (qaPercent > 100 || !isDate(since) || !isDate(asOf)) return null

  return {
    bestWeek: formatNumber(bestWeek),
    bestDay: formatNumber(bestDay),
    qaFirstTry: `${qaPercent}%`,
    features: formatNumber(features),
    scale: `${formatCount(projects, 'project')} side by side, ${formatCount(machines, 'PC')} in the last 30 days`,
    dates: `Since ${formatDate(since)}. Numbers last updated ${formatDate(asOf)}.`,
  }
}
