const { test, assert, sharedApp, readFixture, CATS9, POINTS, DAILY, ESPN, answer } = require('./helpers');

let app;
test.before(async () => { app = await sharedApp(); });

test('reads each league format from Fantrax', async () => {
  const cats = await app.useLeague(CATS9);
  assert.equal(cats.name, 'Keepers and Creepers');
  assert.deepEqual([...cats.cats], ['fgPct', 'ftPct', 'tpm', 'pts', 'reb', 'ast', 'stl', 'blk', 'to']);
  assert.equal(cats.points, undefined);
  assert.equal(app.leagueLineupMode(cats), 'weekly');
  assert.deepEqual(JSON.parse(JSON.stringify(app.slotsFromLeague(cats))), { slots: ['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C', 'FLX'], bench: 5, ir: 1 });
  assert.equal(cats.playoffPeriod, 19);
  assert.equal(cats.standings.length, 10);

  const pts = await app.useLeague(POINTS);
  assert.deepEqual({ ...pts.points }, { ast: 1.5, blk: 2, pts: 1, reb: 1.25, stl: 2, to: -1 });
  assert.equal(app.leagueLineupMode(pts), 'weekly');
  assert.ok(app.slotsFromLeague(pts).slots.filter(s => s === 'FLX').length === 5, 'Flx slots map to FLX');

  const daily = await app.useLeague(DAILY);
  assert.equal(daily.points.dd, 3);
  assert.equal(daily.points.td, 6);
  assert.equal(app.leagueLineupMode(daily), 'daily');
  assert.ok(daily.rosterPeriods.length > 150, 'one lineup period per day');
});

test('points leagues: unusual scoring codes and position-specific points', () => {
  const ss = {
    type: 'HEAD_TO_HEAD_POINTS_BASED',
    scoringCategorySettings: [{ configs: [
      { position: { code: 'DEFAULT' }, points: '1', scoringCategory: { code: 'INDIVIDUAL_POINTS', shortName: 'PTS' } },
      { position: { code: 'DEFAULT' }, points: '-0.5', scoringCategory: { code: 'INDIVIDUAL_FIELD_GOALS_MISSED', shortName: 'FGMI' } },
      { position: { code: 'DEFAULT' }, points: '1', scoringCategory: { code: 'INDIVIDUAL_OFFENSIVE_REBOUNDS', shortName: 'OR' } },
      { position: { code: 'DEFAULT' }, points: '-2', scoringCategory: { code: 'INDIVIDUAL_TECHNICAL_FOULS', shortName: 'TF' } },
      { position: { code: 'C' }, points: '1', scoringCategory: { code: 'INDIVIDUAL_BLOCKS', shortName: 'BLK' } },
    ] }],
  };
  const r = app.fxPointsScoring(ss);
  assert.deepEqual({ ...r.points }, { pts: 1, fgmi: -0.5, oreb: 1 });
  assert.deepEqual([...r.pointsOther], ['TF', 'position-specific points']);
});

test('Fantrax slot names', () => {
  assert.deepEqual(['Flx', 'Util', 'UT', 'PG', 'G/F', 'F/C'].map(s => app.fxSlot(s)), ['FLX', 'FLX', 'FLX', 'PG', 'G/F', 'F/C']);
});

test("before a period's first game the league's rosters are the week just played's: Fantrax's new period, from midnight, is next week's lineups", async () => {
  const fx = s => JSON.parse(readFixture(`fantrax/${CATS9}/${s}.json`)).rosters;
  const starters = r => Object.fromEntries(Object.entries(r).map(([tid, t]) => [tid, t.rosterItems.filter(x => x.status === 'ACTIVE').map(x => x.id).sort()]));
  const ours = r => Object.fromEntries(Object.entries(r).map(([tid, t]) => [tid, t.filter(x => x.st === 'ACTIVE').map(x => x.fid).sort()]));
  try {
    // Monday noon: Fantrax's own answer is already period 2, which starts at 7 PM ET
    app.setClock('2026-10-26T12:00:00-04:00');
    const L = await app.useLeague(CATS9);
    assert.equal(L.rosterPeriod, 1, 'this week: the one that ended last night');
    assert.deepEqual(ours(L.rosters), starters(fx('getTeamRosters-1')));
    assert.equal(L.nextRosters.period, 2, "next week's lineups: the ones being set");
    assert.deepEqual(ours(L.nextRosters.rosters), starters(fx('getTeamRosters')));
    assert.equal(app.fxPeriodFor(app.weekStartAt(0)).n, L.rosterPeriod, "the Matchup tab's week and its lineups agree");
    // tip-off: period 2 is this week
    app.setClock('2026-10-26T19:00:00-04:00');
    const M = await app.useLeague(CATS9);
    assert.equal(M.rosterPeriod, 2);
    assert.deepEqual(ours(M.rosters), starters(fx('getTeamRosters')));
  } finally { app.setClock(); await app.useLeague(CATS9); }
});

test('Fantrax names written differently still match (Nicolas / Nic Claxton)', async () => {
  const { fxPlayers } = await app.fetchFantraxLeague(CATS9);
  const nic = app.get('NBA').players.find(p => p.name === 'Nic Claxton');
  assert.ok(nic, 'fixture has Nic Claxton');
  const ids = JSON.parse(readFixture('fantrax/getPlayerIds.json'));
  const fid = Object.keys(ids).find(k => ids[k].name === 'Claxton, Nicolas');
  assert.equal(fxPlayers[nic.id] && fxPlayers[nic.id].id, fid);
});

test('Fantrax: leagues are reused from the device, shared lists fetched once, failures retried', async () => {
  const calls = [];
  const realFetch = app.fetch;
  app.fetch = url => { calls.push(String(url)); return realFetch(url); };
  try {
    app.localStorage.removeItem('league-layer-fantrax-shared-v1');
    app.set('fxShared', null);
    await app.getLeague(POINTS, true);
    await app.getLeague(CATS9, true);
    assert.equal(calls.filter(u => u.endsWith('data/fantrax.json')).length, 1, "the site's own copy of the lists, once for both leagues");
    assert.equal(calls.filter(u => /getPlayerIds|getAdp/.test(u)).length, 0, 'Fantrax not asked for its lists');
    calls.length = 0;
    await app.getLeague(POINTS);
    assert.equal(calls.length, 0, 'a fresh saved league needs no requests');
  } finally { app.fetch = realFetch; }
  // the site's copy missing, or over 2 days old (the daily job stopped): Fantrax's own, once, matching the same players
  const fromFile = Object.keys((await app.fetchFantraxLeague(CATS9)).fxPlayers).sort();
  for (const answer of [() => Promise.resolve({ ok: false, status: 404 }), () => realFetch('data/fantrax.json').then(r => r.json())
    .then(f => ({ ok: true, status: 200, json: async () => ({ ...f, at: new Date(app.Date.now() - 3 * 864e5).toISOString() }) }))]) {
    calls.length = 0;
    app.fetch = url => { calls.push(String(url)); return String(url).endsWith('data/fantrax.json') ? answer() : realFetch(url); };
    try {
      app.localStorage.removeItem('league-layer-fantrax-shared-v1');
      app.set('fxShared', null);
      const { fxPlayers } = await app.fetchFantraxLeague(CATS9);
      assert.equal(calls.filter(u => u.includes('getPlayerIds')).length, 1);
      assert.equal(calls.filter(u => u.includes('getAdp')).length, 1);
      assert.deepEqual(Object.keys(fxPlayers).sort(), fromFile, "the site's copy matches the same players as Fantrax's");
    } finally { app.fetch = realFetch; }
  }
  app.set('fxShared', null);
  // a server error is retried, then the request succeeds
  let n = 0;
  app.fetch = url => (++n === 1 ? Promise.resolve({ ok: false, status: 503, headers: { get: () => '0' } }) : realFetch(url));
  try {
    const info = await app.fxGet(`getLeagueInfo?leagueId=${POINTS}`);
    assert.ok(info.teamInfo && n === 2, 'one retry after a 503');
  } finally { app.fetch = realFetch; }
  // a "not found" isn't retried
  n = 0;
  app.fetch = () => { n++; return Promise.resolve({ ok: false, status: 404, headers: { get: () => null } }); };
  try { await assert.rejects(app.fxGet('getLeagueInfo?leagueId=nope')); assert.equal(n, 1); } finally { app.fetch = realFetch; }
});

test("a Fantrax league of a sport the site doesn't read (golf) says so, instead of loading as basketball", async () => {
  const group = code => ({ scoringSystem: { scoringCategorySettings: [{ group: { code } }] } });
  assert.equal(app.fxSport(group('BASKETBALL_PLAYER')), 'nba');
  assert.equal(app.fxSport(group('HOCKEY_SKATING')), 'nhl');
  assert.equal(app.fxSport(group('GOLF_GOLFER')), 'golf');
  assert.equal(app.fxSport(group('FOOTBALL_PLAYER')), 'football', 'football on Fantrax: not read yet (Sleeper and ESPN only)');
  assert.equal(app.fxSport({}), 'nba', "groups that don't say: basketball, as before");
  const err = await app.fetchFantraxLeague('golffixture0001').then(() => null, e => e);
  const golf = "That's a Fantrax golf league. On Fantrax, League Layer covers basketball and hockey leagues.";
  assert.equal(err && err.message, golf);
  assert.equal(app.leagueError('golffixture0001', err).message, golf, 'shown as it is');
  assert.equal(app.sportNotRead('Fantrax', 'football').message, "That's a Fantrax football league. On Fantrax, League Layer covers basketball and hockey leagues; football works with ESPN and Sleeper leagues.");
  assert.equal(app.sportNotRead('Sleeper', 'LCS').message, "That's a Sleeper LCS league. On Sleeper, League Layer covers basketball and football leagues.");
});

test("Fantrax's 'too many requests' in a normal answer waits as long as it says, then asks again", async () => {
  const realFetch = app.fetch;
  let limited = 1, calls = 0;
  const busy = JSON.stringify({ error: { onScreen: false, code: 'RATE_LIMITED', message: 'Too many requests - getDraftResults may be called at most once every 1 seconds per IP address.' } });
  app.fetch = (url, init) => {
    if (!String(url).includes('getDraftResults')) return realFetch(url, init);
    calls++;
    return limited-- > 0 ? Promise.resolve({ ok: true, status: 200, text: async () => busy }) : realFetch(url, init);
  };
  forgetLeague(POINTS); // (kept from an earlier read, its finished draft isn't asked for at all)
  try {
    const t0 = Date.now();
    const { league } = await app.fetchFantraxLeague(POINTS);
    assert.ok(league.draft && league.draft.picks.length && !league.draftFailed, 'the draft, not "no draft"');
    assert.equal(calls, 2);
    assert.ok(Date.now() - t0 >= 1000, 'waited the second it asked for');
  } finally { app.fetch = realFetch; }
});

test("read again, a Fantrax league asks only for what can change: a finished draft and week 1's rosters come from the copy kept here", async () => {
  const realFetch = app.fetch, asked = [];
  app.fetch = (url, init) => { asked.push(String(url).replace(/^.*\/fxea\/general\//, '').split('?')[0] + (String(url).includes('period=1') ? '(1)' : '')); return realFetch(url, init); };
  try {
    forgetLeague(POINTS);
    const first = await app.getLeague(POINTS, true);
    assert.ok(asked.includes('getDraftResults'), 'the first read asks for the draft');
    assert.equal(first.league.draft.state, 'completed');
    asked.length = 0;
    const again = await app.getLeague(POINTS, true);
    assert.ok(!asked.includes('getDraftResults') && !asked.includes('getTeamRosters(1)'), `asked: ${asked.join(', ')}`);
    assert.equal(JSON.stringify(again.league.draft), JSON.stringify(first.league.draft), 'the same draft, keepers and all');
    assert.equal(JSON.stringify(again.league.openingRosters), JSON.stringify(first.league.openingRosters));
    assert.ok(again.same, 'nothing new on Fantrax: same');
    // a past season's read (opening) asks for everything, as before
    asked.length = 0;
    await app.fetchFantraxLeague(POINTS, { opening: true });
    assert.ok(asked.includes('getDraftResults'));
  } finally { app.fetch = realFetch; }
});

function forgetLeague(id) { const all = app.readLeagueCache(); delete all[id]; app.localStorage.setItem(app.FX_CACHE_KEY, JSON.stringify(all)); }

test("Fantrax asking for an API key (Dec 16, 2026): said plainly, no automatic reads after, and your league's team waits for its next read", async () => {
  const { loadApp } = require('./harness');
  const a = loadApp(); await a.ready();
  const realFetch = a.fetch;
  const refused = JSON.stringify({ error: { onScreen: false, code: 'WARNING', message: 'This API requires an API key. Request one at https://www.fantrax.com/developer' } });
  const close = () => { a.fetch = (url, init) => (String(url).includes('/fxea/general/') ? Promise.resolve({ ok: true, status: 200, text: async () => refused }) : realFetch(url, init)); };
  await a.switchLeague(POINTS);
  const team = a.fxLeague().teams[1].id;
  a.adoptTeam(team); a.commit();
  assert.ok(a.autoReadable(a.fxLeague()));
  // the league not kept on this device, and Fantrax refusing: the site league is shown, your team kept under your league
  const all = a.readLeagueCache(); delete all[POINTS]; a.localStorage.setItem(a.FX_CACHE_KEY, JSON.stringify(all));
  close();
  const err = await a.fxGet(`getLeagueInfo?leagueId=${POINTS}`).then(() => null, e => e);
  assert.equal(err && err.message, a.FX_CLOSED, 'said plainly, not "Fantrax didn\'t find that league"');
  assert.equal(a.leagueError(POINTS, err).message, a.FX_CLOSED);
  // the site's own league, opened from a link on a device with no copy: the daily file's; a read asked for still fails
  const site = a.get('sportFiles').nba.siteLeague;
  const res = await a.getLeague(site.id, false, true);
  assert.ok(res.league === site && Object.keys(res.fxPlayers).length, "the daily file's copy, its players matched");
  await assert.rejects(a.getLeague(site.id, true));
  await a.loadNba(true); // (the page opened again: the data file's league first, then yours)
  assert.equal(a.get('state').fxTeam, null);
  assert.equal(a.get('state').leagueStates[POINTS].fxTeam, team, 'the pick waits under its league');
  // Fantrax back: the next load reads the league and your team is back
  a.fetch = realFetch;
  a.set('fxClosed', false);
  await a.loadNba(true);
  assert.equal(a.get('state').fxLeagueId, POINTS);
  assert.equal(a.get('state').fxTeam, team, 'your team again, not the landing page');
  // once Fantrax has refused, this visit doesn't read it on its own (↻ Reload still asks)
  a.set('fxClosed', true);
  assert.ok(!a.autoReadable(a.fxLeague()));
});

test("the site's own league kept by the daily job on a day Fantrax didn't answer is judged by when it was read (readAt), not by the file's time", async () => {
  const site = app.get('NBA').siteLeague;
  const was = site.readAt;
  try {
    site.readAt = new Date(app.Date.now() - 2 * 864e5).toISOString();
    assert.equal(app.siteReadAt(), Date.parse(site.readAt));
    const kept = app.readLeagueCache();
    app.localStorage.removeItem(app.FX_CACHE_KEY); // (no read of it on this device)
    assert.equal(app.leagueReadAt(site.id), Date.parse(site.readAt));
    assert.ok(app.siteLeagueStale(site.id), 'two days old: read again behind the page');
    app.localStorage.setItem(app.FX_CACHE_KEY, JSON.stringify(kept));
    delete site.readAt;
    assert.equal(app.siteReadAt(), Date.parse(app.get('NBA').updated));
  } finally { if (was) site.readAt = was; }
});

// ----- the relay (relay/index.js): Fantrax asked from the server whose IPs its key is for -----
async function relayWith(answerOf, opts = {}) {
  const { makeRelay } = await import('../relay/index.js');
  const t = { now: 1e12, asked: [], agents: [] };
  const relay = makeRelay({
    key: () => ('key' in opts ? opts.key : 'sekret'), now: () => t.now, sleep: async ms => { t.now += ms; },
    fetch: async (url, init) => { t.asked.push(String(url)); t.agents.push(init.headers['User-Agent']); const a = answerOf(String(url), t.asked.length); return new Response(typeof a === 'string' ? a : JSON.stringify(a.body), { status: a.status || 200 }); },
  });
  const get = async (path, headers = { Origin: 'https://leaguelayer.com' }, method = 'GET') => {
    const r = await relay(new Request(`https://relay.test${path}`, { headers, method }));
    return { status: r.status, text: await r.text(), cors: r.headers.get('Access-Control-Allow-Origin') };
  };
  return { t, get };
}
const FXP = '/fxea/general/';

test("the relay asks Fantrax with the key and the site's name, shares the answer, and never gives the key out", async () => {
  const { t, get } = await relayWith(url => `{"leagueName":"L","echo":"${url}"}`);
  const [a, b] = await Promise.all([get(`${FXP}getLeagueInfo?leagueId=${POINTS}`), get(`${FXP}getLeagueInfo?leagueId=${POINTS}&x=1`)]);
  assert.equal(a.status, 200);
  assert.equal(a.cors, 'https://leaguelayer.com');
  assert.equal(b.text, a.text);
  assert.deepEqual(t.asked, [`https://www.fantrax.com/fxea/general/getLeagueInfo?leagueId=${POINTS}&apiKey=sekret`], 'two visitors at once: one request, only the parameters the call takes');
  assert.match(t.agents[0], /^LeagueLayer\/1\.0/);
  assert.ok(!a.text.includes('sekret'), 'the key is cut from whatever Fantrax says back');
  await get(`${FXP}getLeagueInfo?leagueId=${POINTS}`);
  assert.equal(t.asked.length, 1, 'a third, from memory');
  t.now += 91e3;
  await get(`${FXP}getLeagueInfo?leagueId=${POINTS}`);
  assert.equal(t.asked.length, 2, 'asked again after a minute and a half: a reload by hand is always new');
});

test("the relay answers the site's pages and jobs only, and only the calls they make", async () => {
  const { t, get } = await relayWith(() => '{}');
  const info = `${FXP}getLeagueInfo?leagueId=${POINTS}`;
  assert.equal((await get(info, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await get(info, { 'User-Agent': 'curl/8' })).status, 403);
  assert.equal((await get(info, {}, 'POST')).status, 403);
  assert.equal((await get(info, undefined, 'POST')).status, 405);
  for (const bad of ['getSecrets?leagueId=abcdef', 'constructor?leagueId=abcdef', 'getLeagueInfo', 'getLeagueInfo?leagueId=a%26b%3Dcdef', 'getTeamRosters?leagueId=abcdef&period=x', 'getAdp?sport=MLB'])
    assert.ok([400, 404].includes((await get(FXP + bad)).status), bad);
  assert.equal(t.asked.length, 0, 'none of them reached Fantrax');
  assert.equal((await get(info, { 'User-Agent': 'LeagueLayer/1.0 (+https://leaguelayer.com)' })).status, 200, 'the daily job');
  assert.equal((await get(info, { 'User-Agent': 'LeagueLayer-LinkPreview/1.0' })).status, 200, 'the link previews');
  let last; for (let i = 0; i < 260; i++) last = await get(info);
  assert.equal(last.status, 429, 'one visitor asking without end');
});

test('the relay keeps what no longer changes for hours: a finished draft, finished periods', async () => {
  const { t, get } = await relayWith(url => (url.includes('getDraftResults') ? '{"draftState":"completed"}' : url.includes('period=') ? '{"period":3}' : '{"period":10}'));
  const ask = async p => { const n = t.asked.length; await get(FXP + p); return t.asked.length > n; };
  const R = `getTeamRosters?leagueId=${POINTS}`;
  assert.ok(await ask(R));
  for (const p of [`getDraftResults?leagueId=${POINTS}`, `${R}&period=3`, `${R}&period=9`, `${R}&period=11`]) assert.ok(await ask(p));
  t.now += 5 * 60e3;
  assert.ok(!await ask(`getDraftResults?leagueId=${POINTS}`));
  assert.ok(!await ask(`${R}&period=3`));
  assert.ok(await ask(`${R}&period=9`), 'the one just before may still be on until its first game');
  assert.ok(await ask(`${R}&period=11`), "next week's lineups are being set");
});

test("the relay waits out Fantrax's limits, spaces drafts, and says plainly when it can't", async () => {
  const limited = '{"error":{"code":"RATE_LIMITED","message":"may be called at most once every 5 seconds per IP address."}}';
  let r = await relayWith((url, n) => (n === 1 ? limited : '{"draftState":"completed"}'));
  assert.match((await r.get(`${FXP}getDraftResults?leagueId=${POINTS}`)).text, /completed/, 'asked again once the wait is over');
  r = await relayWith(() => '{"draftState":"completed"}');
  const from = r.t.now;
  await r.get(`${FXP}getDraftResults?leagueId=aaaaaa`); await r.get(`${FXP}getDraftResults?leagueId=bbbbbb`);
  assert.ok(r.t.now - from >= 5000, "two leagues' drafts, 5 seconds apart");
  r = await relayWith(() => limited);
  assert.match((await r.get(`${FXP}getDraftResults?leagueId=${POINTS}`)).text, /RATE_LIMITED.*every 5 seconds/, 'as Fantrax says it: the page waits and asks again');
  r = await relayWith(() => ({ status: 503, body: {} }));
  assert.equal((await r.get(`${FXP}getStandings?leagueId=${POINTS}`)).status, 502);
  assert.equal(r.t.asked.length, 2, 'a server error: once more, then given up');
  await r.get(`${FXP}getStandings?leagueId=${POINTS}`);
  assert.equal(r.t.asked.length, 4, 'a failure is never kept');
  r = await relayWith(() => '{}', { key: '' });
  assert.match((await r.get(`${FXP}getStandings?leagueId=${POINTS}`)).text, /API key/, 'without its key: what the page knows as closed (FX_CLOSED)');
  assert.equal(r.t.asked.length, 0);
});
