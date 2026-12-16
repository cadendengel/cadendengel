// Apply saved/system theme before first paint to avoid a light-mode flash.
// Loaded as a classic, blocking script from index.html so the CSP can stay script-src 'self'.
try {
  document.documentElement.setAttribute('data-theme',
    localStorage.getItem('theme') ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
} catch {
  // Storage blocked: the CSS default theme applies.
}
