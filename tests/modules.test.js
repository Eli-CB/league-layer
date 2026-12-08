// The modules themselves, in a stand-in page: every file in index.html must load, and the whole
// graph must evaluate and start up. The other tests run the same files in one shared vm scope
// (harness.js), which can't see the failures real modules have: a file's top-level code touching
// another file's const/let while an import cycle settles. Only this file catches those.
process.env.TZ = 'America/New_York';
const test = require('node:test');
const assert = require('node:assert/strict');

// the app's own timers (live's poll, auto-reload's) must not hold this file's run open
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...a) => { const t = realSetTimeout(f, ms, ...a); if (t.unref) t.unref(); return t; };

test('every module in index.html evaluates, and boot runs init after the whole graph', async () => {
  class El {
    constructor() {
      this.dataset = {}; this.style = { setProperty() {}, removeProperty() {} }; this.hidden = false;
      this.innerHTML = ''; this.textContent = ''; this.value = ''; this.open = false;
      this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    }
    addEventListener() {} removeEventListener() {} setAttribute() {} removeAttribute() {}
    scrollIntoView() {} showModal() {} close() {} focus() {} closest() { return null; }
    querySelector() { return null; } querySelectorAll() { return []; }
  }
  const document = {
    documentElement: new El(), body: new El(), title: '',
    querySelector: () => new El(), querySelectorAll: () => [], getElementById: () => new El(),
    addEventListener() {}, createElement: () => new El(), hidden: false,
  };
  Object.assign(globalThis, {
    document,
    location: { hostname: 'example.test', hash: '', search: '', pathname: '/', reload() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, get length() { return 0; } },
    fetch: () => Promise.resolve({ ok: false, status: 404, text: async () => null, json: async () => null }),
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    history: { replaceState() {} },
    requestAnimationFrame: f => realSetTimeout(f, 0), confirm: () => true,
    addEventListener() {}, scrollTo() {}, getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async () => {} } }, configurable: true });
  globalThis.window = globalThis;
  const fs = require('fs'), path = require('path');
  const files = [...fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')
    .matchAll(/<script[^>]*src="(js\/[^"?]+)\?v=__BUILD__"/g)].map(m => m[1]);
  assert.ok(files.length > 20, 'the script list was found');
  // the same ?v=__BUILD__ specifier the modules use on each other, so each file is one instance
  for (const f of files) await import('../' + f + '?v=__BUILD__'); // a throw (missing import, early read) fails here
});
