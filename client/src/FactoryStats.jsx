import { useEffect, useState } from 'react'
import { publicStats } from './publicStats'

const TIMEOUT_MS = 8000

// Never visible: while the file loads, these texts keep the space the real ones will need.
const SPACER = publicStats({
  schema: 3,
  since: '2026-12-12',
  as_of: '2026-12-28',
  best_week_merged_prs: 888,
  best_day_merged_prs: 888,
  features_built_total: 888,
  projects_total: 8,
  machines_last_30_days: 8,
  qa_first_try_percent_7_days: 88,
})

function FactoryStats() {
  // undefined while the file loads, null when it cannot be used
  const [stats, setStats] = useState(undefined)

  useEffect(() => {
    const controller = new AbortController()
    let isDone = false
    let timer = null

    const finish = (value) => {
      if (isDone) return
      isDone = true
      clearTimeout(timer)
      setStats(value)
    }

    const load = async () => {
      try {
        const response = await fetch('/stats.json', { signal: controller.signal })
        finish(response.ok ? publicStats(await response.json()) : null)
      } catch {
        finish(null)
      }
    }

    timer = setTimeout(() => {
      finish(null)
      controller.abort()
    }, TIMEOUT_MS)
    load()

    return () => {
      isDone = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [])

  if (stats === null) return null

  const isLoading = stats === undefined
  const shown = stats ?? SPACER
  const numbers = [
    { value: shown.bestDay, label: 'pull requests merged in my best day' },
    // Fixed text: the file's median also counts the factory's work on itself.
    { value: 'under 30 min', label: 'task length, the median on the projects it builds' },
    { value: shown.qaFirstTry, label: 'of tasks passed QA first try, last 7 days' },
    { value: shown.features, label: 'new features built' },
  ]

  return (
    <section
      id="software-factory"
      className={`container factory-stats${isLoading ? ' factory-stats-loading' : ''}`}
      aria-hidden={isLoading ? 'true' : undefined}
    >
      <h3>My Software Factory</h3>
      <p className="factory-stats-intro">This is the coolest thing I&apos;ve built. It&apos;s capable of planning, building, testing, shipping, and much more.</p>
      <div className="factory-stats-card">
        <div className="factory-stats-columns">
          <div>
            <p className="factory-stats-big">{shown.bestWeek}</p>
            <p className="factory-stats-big-label">pull requests merged in my best week</p>
          </div>
          <div className="factory-stats-numbers">
            {numbers.map(({ value, label }) => (
              <div key={label}>
                <p className="factory-stats-value">{value}</p>
                <p className="factory-stats-label">{label}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="factory-stats-bottom">
          <p>{shown.scale}</p>
          <p>{shown.dates}</p>
        </div>
      </div>
    </section>
  )
}

export default FactoryStats
