// leaguelayer.com's only script (README.md beside this, "Link previews"): a link someone shares (?league=<id>...) shows
// its league's name and what it opens in the card a chat app draws for it. Those apps read the page's og: tags and never
// run its code, so the page's own tags are rewritten here, for the home page only (run_worker_first in wrangler.toml);
// every other file, and the home page without ?league=, is the static file untouched. The picture stays icons/og.png.

const SITE = 'https://leaguelayer.com';
const NAME_DAY = 86400, MISS = 3600; // a league's name kept a day in Cloudflare's cache, one that wasn't found an hour
const WAIT = 2500; // ms a league's site may take before the card goes out as the plain one

// (fantrax.js leagueSourceOf, kept the same)
const sourceOf = id => (/^(nba|\d+)\.l\.\d+$/.test(id) ? 'yahoo' : /^\d{15,20}$/.test(id) ? 'sleeper' : /^\d+(-\d{4})?$/.test(id) ? 'espn' : 'fantrax');

// (a user-agent of its own: a Worker's fetch sends none, and Fantrax answers 403 to that, seen Dec 13, 2026)
const getJson = async url => {
  const r = await fetch(url, { signal: AbortSignal.timeout(WAIT), headers: { accept: 'application/json', 'user-agent': 'LeagueLayer-LinkPreview/1.0 (+https://leaguelayer.com)' } });
  return r.ok ? r.json() : null;
};

// The league's name as its own site gives it ('' when none answers)
async function askName(id) {
  const src = sourceOf(id);
  if (src === 'sleeper') return ((await getJson(`https://api.sleeper.app/v1/league/${id}`)) || {}).name || '';
  if (src === 'fantrax') return ((await getJson(`https://fantrax-relay-production-52907a3b.up.railway.app/fxea/general/getLeagueInfo?leagueId=${encodeURIComponent(id)}`)) || {}).leagueName || '';
  if (src === 'espn') {
    // its ID doesn't say the sport: basketball's season is named for the year it ends, football's for the year it starts
    // (espn.js); a past season's ID ends in its year (espnPastOf)
    const m = id.match(/^(\d+)(?:-(\d{4}))?$/), now = new Date(), y = now.getUTCFullYear(), fall = now.getUTCMonth() >= 8;
    const tries = [['fba', m[2] || y + (fall ? 1 : 0)], ['ffl', m[2] || (now.getUTCMonth() >= 2 ? y : y - 1)]];
    for (const [game, season] of tries) {
      const j = await getJson(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/${game}/seasons/${season}/segments/0/leagues/${m[1]}?view=mSettings`).catch(() => null);
      const name = j && j.settings && j.settings.name;
      if (name) return name;
    }
  }
  return ''; // (Yahoo's leagues are private: nothing to read without its sign-in)
}

// ...kept in Cloudflare's cache, so a link pasted in a busy chat asks the league's site once a day
async function leagueName(id, ctx) {
  const cache = caches.default, key = new Request(`${SITE}/__preview-name/v2/${encodeURIComponent(id)}`);
  const kept = await cache.match(key);
  if (kept) return kept.text();
  const name = (await askName(id).catch(() => '')).trim().slice(0, 80);
  ctx.waitUntil(cache.put(key, new Response(name, { headers: { 'cache-control': `max-age=${name ? NAME_DAY : MISS}` } })));
  return name;
}

// What the link opens, from what's after ? (the part after # never reaches a server): the share links built by
// recapUrl (recap.js), tradeUrl (trades.js), trendsShare (trends.js), awardsShare (history.js) and draftUrl (draft.js), which has only ?league=
function previewText(q, name) {
  const n = parseInt(q.get('period') || q.get('week'), 10), view = q.get('view');
  const league = name || 'your league';
  if (n > 0) {
    const what = view === 'games' ? 'top games' : view === 'players' ? 'players recap' : view === 'teams' ? 'fantasy teams recap' : 'recap';
    return { title: `Period ${n} ${what}${name ? `: ${name}` : ''}`,
      desc: `The standouts, every final and the period’s awards in ${league}. Free on League Layer, no sign-up.` };
  }
  if (q.get('awards')) return { title: `Season awards${name ? `: ${name}` : ''}`,
    desc: `Best draft, Best manager, Week of the Year, Heartbreak Hotel and more, for every team in ${league}. Free on League Layer, no sign-up.` };
  if (q.get('from') && q.get('to')) return { title: `A trade${name ? ` in ${name}` : ''}`,
    desc: 'Both sides of the deal, side by side: each player’s value, his playoff games and what it does to each team. Free on League Layer, no sign-up.' };
  if (q.get('trend')) { const up = q.get('trend') !== 'down';
    return { title: `${up ? 'Heating up' : 'Cooling off'}${name ? ` in ${name}` : ''}`,
      desc: `Who’s ${up ? 'playing above' : 'falling below'} his season over his last 5 games in ${league}. Free on League Layer, no sign-up.` }; }
  return { title: name ? `${name}: draft recap` : 'Draft recap',
    desc: `Every pick and the draft’s standouts in ${league}. Free on League Layer, no sign-up.` };
}

// Preview apps undo &amp; and &quot; but some show &#39; as it is (docs/hosting.md): a typed ' becomes ’
const tidy = s => String(s).replace(/'/g, '’');

// A person's browser says it's opening a page (Sec-Fetch-Dest); a preview app is a plain fetch that doesn't, or names itself.
// A person gets the page at once: its code never reads these tags, and the league's site is asked by the page itself.
const BOTS = /bot|facebookexternalhit|facebot|whatsapp|telegram|slack|discord|skype|linkedin|pinterest|embedly|iframely|preview|vkshare|redditbot|mastodon|signal|viber|groupme|snapchat|google|bing|yandex|duckduck/i;
const isPreviewer = req => BOTS.test(req.headers.get('user-agent') || '') || !req.headers.get('sec-fetch-dest');

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), id = (url.searchParams.get('league') || '').trim();
    const page = await env.ASSETS.fetch(req);
    if (!id || req.method !== 'GET' || !page.ok || !(page.headers.get('content-type') || '').includes('text/html') || !isPreviewer(req)) return page;
    const { title, desc } = previewText(url.searchParams, tidy(await leagueName(id, ctx)));
    const set = (sel, value) => [sel, { element: el => el.setAttribute('content', value) }];
    let rw = new HTMLRewriter();
    for (const [sel, h] of [set('meta[property="og:title"]', title), set('meta[property="og:description"]', desc),
      set('meta[name="description"]', desc), set('meta[property="og:url"]', url.href)]) rw = rw.on(sel, h);
    rw = rw.on('title', { element: el => el.setInnerContent(`${title} · League Layer`) })
      // a league's own page isn't for search results: they keep showing the home page
      .on('head', { element: el => el.append('<meta name="robots" content="noindex">', { html: true }) });
    const out = rw.transform(page);
    const headers = new Headers(out.headers);
    headers.set('cache-control', 'no-store'); headers.delete('etag'); // (each link's own card, never another's copy)
    return new Response(out.body, { status: out.status, headers });
  },
};
