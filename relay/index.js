// League Layer's Fantrax relay: a Railway Function (one file, run by Bun; relay/README.md) that asks Fantrax's API for the
// site's pages, the daily job and the link previews. Fantrax's key works only from this server's fixed IPs, and stays
// here: it's the FANTRAX_API_KEY variable, never in an answer, a log or this file.
// GET /fxea/general/<call>?<params>, the same address and answer as Fantrax's own. What it adds: answers kept in memory and
// shared between visitors, one request for people asking the same thing at once, and a pace Fantrax can live with.

const FANTRAX = 'https://www.fantrax.com/fxea/general/';
const AGENT = 'LeagueLayer/1.0 (+https://leaguelayer.com)';
const ORIGINS = new Set(['https://leaguelayer.com', ...[5173, 5174, 5175, 5176, 5177, 5178, 5179].map(p => `http://localhost:${p}`)]);
const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN;

// The calls the site makes, each with the parameters it takes; anything else is refused (nobody else's Fantrax key)
const LEAGUE = /^[A-Za-z0-9]{6,32}$/, PERIOD = /^\d{1,3}$/, SPORT = /^(NBA|NHL)$/;
const CALLS = {
  getLeagueInfo: { need: { leagueId: LEAGUE } },
  getTeamRosters: { need: { leagueId: LEAGUE }, may: { period: PERIOD } },
  getDraftResults: { need: { leagueId: LEAGUE } },
  getStandings: { need: { leagueId: LEAGUE } },
  getDraftPicks: { need: { leagueId: LEAGUE } },
  getPlayerIds: { need: { sport: SPORT } },
  getAdp: { need: { sport: SPORT } },
};

const LIVE = 90 * SEC;           // what changes during a week: under the page's 2 minutes between reloads (RELOAD_COOL)
const KEEP_BYTES = 200e6;        // about how much is kept in memory; the longest unused goes first
const WIDTH = 4, GAP = 150;      // requests to Fantrax at once, and ms between their starts
const DRAFT_GAP = 5250;          // Fantrax: getDraftResults at most once every 5 seconds per IP address
const PATIENCE = 12 * SEC;       // a request that would wait longer for its turn is told "busy" (the page asks again)
const PER_VISITOR = 240;         // requests a minute from one address
const NO_KEY = { error: { code: 'WARNING', message: 'This API requires an API key (the relay has none yet).' } };
const BUSY = { error: { code: 'RATE_LIMITED', message: 'The relay is busy: ask at most once every 5 seconds.' } };

export function makeRelay({ key = () => '', fetch: ask = fetch, now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const kept = new Map();        // address -> { text, until }, longest unused first
  const asking = new Map();      // address -> the request under way, shared
  const current = new Map();     // league -> its current period, as its rosters last said
  const visitors = new Map();    // address of a visitor -> requests this minute
  const counts = { asked: 0, shared: 0, failed: 0 };
  let bytes = 0, minute = 0, active = 0, nextStart = 0, nextDraft = 0;

  function keep(path, text, ms) {
    drop(path);
    kept.set(path, { text, until: now() + ms });
    bytes += text.length;
    for (const old of kept.keys()) { if (bytes <= KEEP_BYTES || old === path) break; drop(old); }
  }
  function drop(path) {
    const k = kept.get(path);
    if (k) { bytes -= k.text.length; kept.delete(path); }
  }
  function look(path) {
    const k = kept.get(path);
    if (!k) return null;
    if (k.until <= now()) { drop(path); return null; }
    kept.delete(path); kept.set(path, k); // (used just now)
    return k.text;
  }

  // How long an answer is kept: a finished draft, a finished period's rosters and the player lists hardly change
  function lifeOf(call, q, j) {
    if (j && j.error) return MIN;
    if (call === 'getPlayerIds' || call === 'getAdp') return 6 * HOUR;
    if (call === 'getDraftPicks') return 5 * MIN;
    if (call === 'getDraftResults') return j && j.draftState === 'completed' ? 6 * HOUR : 30 * SEC;
    if (call === 'getTeamRosters') {
      if (!q.period) { if (j && j.period) { current.delete(q.leagueId); current.set(q.leagueId, j.period); if (current.size > 5000) current.delete(current.keys().next().value); } return LIVE; }
      // (Fantrax moves to a new period at midnight, before the one before is over at its first game: only those before that one)
      return +q.period < (current.get(q.leagueId) || 0) - 1 ? 6 * HOUR : LIVE;
    }
    return LIVE;
  }

  // A turn to ask Fantrax: false when it would be too long a wait
  async function turn(call, from) {
    for (;;) {
      const t = now(), draft = call === 'getDraftResults';
      const at = Math.max(nextStart, draft ? nextDraft : 0);
      if (active < WIDTH && at <= t) {
        active++; nextStart = t + GAP;
        if (draft) nextDraft = t + DRAFT_GAP;
        return true;
      }
      if (Math.max(at, t) - from > PATIENCE) return false;
      await sleep(Math.max(at - t, 50));
    }
  }

  // One answer from Fantrax: { status, text, body }. Its "too many requests" (a 200 with an error in it) is waited out here
  async function askFantrax(call, path) {
    const from = now();
    for (let i = 0; ; i++) {
      if (!(await turn(call, from))) return { status: 200, body: BUSY };
      let r = null, text = '';
      try {
        counts.asked++;
        r = await ask(`${FANTRAX}${path}&apiKey=${encodeURIComponent(key())}`, { headers: { 'User-Agent': AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(20 * SEC) });
        text = await r.text();
      } catch (e) { r = null; } finally { active--; }
      let j;
      if (r && r.ok) try { j = JSON.parse(text); } catch (e) { r = null; }
      if (r && r.ok) {
        if (!(j && j.error && j.error.code === 'RATE_LIMITED')) return { status: 200, body: j, text };
        const wait = (+(String(j.error.message || '').match(/every (\d+) seconds?/) || [])[1] || 5) * SEC + 250;
        if (i >= 2 || now() + wait - from > PATIENCE) return { status: 200, body: BUSY };
        await sleep(wait);
        continue;
      }
      if (i >= 1 || (r && r.status < 500)) { counts.failed++; return { status: 502, body: { error: { code: 'UPSTREAM', message: `Fantrax answered ${r ? r.status : 'nothing'}` } } }; }
      await sleep(600);
    }
  }

  async function answer(call, q, path) {
    const had = look(path);
    if (had) { counts.shared++; return { status: 200, text: had }; }
    if (!key()) return { status: 200, text: JSON.stringify(NO_KEY) };
    if (asking.has(path)) { counts.shared++; return asking.get(path); }
    const p = askFantrax(call, path).then(({ status, body, text }) => {
      // (whatever Fantrax says back, the key never goes out)
      const out = (text || JSON.stringify(body)).split(key()).join('***');
      if (status === 200 && body !== BUSY) keep(path, out, lifeOf(call, q, body));
      return { status, text: out };
    }).finally(() => asking.delete(path));
    asking.set(path, p);
    return p;
  }

  function tooMany(who) {
    const m = Math.floor(now() / MIN);
    if (m !== minute) { minute = m; visitors.clear(); }
    const n = (visitors.get(who) || 0) + 1;
    visitors.set(who, n);
    return n > PER_VISITOR;
  }

  return async function handle(req) {
    const url = new URL(req.url), origin = req.headers.get('Origin') || '';
    const head = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' };
    const say = (status, body, more) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { ...head, ...more } });
    if (url.pathname === '/health') return say(200, { ok: true, key: !!key(), kept: kept.size, ...counts });
    // the site's pages, and the site's own jobs by name (update_data.py, hosting/preview.js): not an open door to the key
    if (origin ? !ORIGINS.has(origin) : !/^LeagueLayer\b/.test(req.headers.get('User-Agent') || '')) return say(403, { error: { message: "This is League Layer's own server." } });
    if (origin) head['Access-Control-Allow-Origin'] = origin;
    if (req.method === 'OPTIONS') return say(204, '', { 'Access-Control-Allow-Methods': 'GET' });
    if (req.method !== 'GET') return say(405, { error: { message: 'GET only' } });
    const call = (url.pathname.match(/^\/fxea\/general\/([A-Za-z]+)$/) || [])[1], spec = Object.hasOwn(CALLS, call || '') ? CALLS[call] : null;
    if (!spec) return say(404, { error: { message: 'No such call' } });
    const q = {};
    for (const [k, ok] of Object.entries({ ...spec.need, ...spec.may })) {
      const v = url.searchParams.get(k);
      if (v == null ? spec.need[k] : !ok.test(v)) return say(400, { error: { message: `${k} is missing or wrong` } });
      if (v != null) q[k] = v;
    }
    if (tooMany(req.headers.get('X-Real-IP') || '?')) return say(429, { error: { message: 'Too many requests' } }, { 'Retry-After': '10', 'Access-Control-Expose-Headers': 'Retry-After' });
    const { status, text } = await answer(call, q, `${call}?${new URLSearchParams(q)}`);
    return say(status, text);
  };
}

if (typeof Bun !== 'undefined') {
  const handle = makeRelay({ key: () => (Bun.env.FANTRAX_API_KEY || '').trim() });
  Bun.serve({ port: Number(Bun.env.PORT || 3000), idleTimeout: 60, fetch: handle, error: () => new Response('{"error":{"message":"The relay failed"}}', { status: 500 }) });
  console.log(`relay up, key ${Bun.env.FANTRAX_API_KEY ? 'set' : 'missing'}`);
}
