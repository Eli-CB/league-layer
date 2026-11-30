// This device's Light/Dark choice, set from <head> before anything is drawn: when only actions.js's init set it, after
// every script had loaded, the loader showed in the phone's own theme first (dark, then light once loaded).
// Also the browser bar's color (theme-color), which otherwise follows the phone's theme, not the site's.
const THEME_KEY = 'league-layer-theme';
const THEME_BARS = { light: '#ffffff', dark: '#141416' }; // index.html's theme-color metas, one for each

function applyTheme(t) {
  if (t) document.documentElement.dataset.theme = t;
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    m.content = THEME_BARS[THEME_BARS[t] ? t : /dark/.test(m.media) ? 'dark' : 'light'];
  }
}
try { applyTheme(localStorage.getItem(THEME_KEY)); } catch (e) { /* no storage: the device's theme */ }
