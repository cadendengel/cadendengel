// Apply saved/system theme before first paint to avoid a light-mode flash.
// Loaded as a classic, blocking script from index.html and 404.html so the CSP can stay script-src 'self'.
{
  let theme = null;
  try {
    theme = localStorage.getItem('theme');
  } catch {
    // Storage blocked: fall back to the system preference.
  }
  try {
    document.documentElement.setAttribute('data-theme',
      theme ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  } catch {
    // No matchMedia: the CSS default theme applies.
  }
}
