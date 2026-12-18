// Turn the Inter preload link into a stylesheet once the page has parsed, so the font doesn't block first paint.
// Loaded as a deferred same-origin script from index.html so the CSP can stay script-src 'self'.
{
  const link = document.querySelector('link[rel="preload"][href*="family=Inter"]');
  if (link) link.rel = 'stylesheet';
}
