// The numbers in the two factory sentences. vite.config.js reads public/stats.json with this while it
// builds the site, so the page itself loads nothing.

// Shown when the file is missing or broken: what factoryNumbers gave for the file of 2026-12-27.
export const lastKnownNumbers = Object.freeze({ mergedPrs: '1,000', projects: '7' })

// `text` is the content of stats.json, or null when there is no file. Returns lastKnownNumbers itself,
// never just one of its two numbers, when the file cannot be used.
export function factoryNumbers(text) {
  try {
    const { merged_prs_total: merged, projects_total: projects } = JSON.parse(text)
    if (Number.isInteger(merged) && merged > 100 && Number.isInteger(projects) && projects > 1) {
      // The sentences say "over", so the hundred has to be below the real number: 600 gives 500.
      const hundreds = Math.floor((merged - 1) / 100) * 100
      return { mergedPrs: hundreds.toLocaleString('en-US'), projects: String(projects) }
    }
  } catch {
    // Not JSON, or JSON null.
  }
  return lastKnownNumbers
}
