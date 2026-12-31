const { loadApp, POINTS, quiet, test, assert, sharedApp, readFixture, CATS9, ESPN, useTeam, between, onDay } = require('./helpers');

let app;
test.before(async () => { app = await sharedApp(); });

test("Live: a starter's game his team finished without him is a red missed game in the games chip, not left out", async () => {
  await app.loadBoxes();
  await app.useLeague(CATS9);
  const box = app.get('BOX'), k = [...box.finals].find(x => x.startsWith('2026-10-24 '));
  const [d, team] = k.split(' ');
  const out = { name: 'Out Guy', team, nbaId: 'no-such-id', status: 'Out' };
  const n = JSON.parse(JSON.stringify(app.dashPace({ starters: [out] }, { all: [d] })));
  assert.equal(n.missed, 1);
  assert.equal(n.played, 0);
  const chip = app.dashPaceChips({ starters: [out] }, { all: [d] });
  assert.match(chip, /<b>0<\/b><span class="pos-bad">1<\/span>/, 'missed sits beside played');
  assert.match(chip, /1 missed/);
  // a game not yet known to be over isn't missed
  assert.ok(!/pos-bad/.test(app.dashPaceChips({ starters: [out] }, { all: ['2099-01-01'] })));
  // games to come for a starter marked Out: their own faded red number at the end, not in to come
  const sched = app.get('teamDates').get(team), next = [...sched].sort().find(x => x > '2026-10-26');
  const ahead = app.dashPace({ starters: [out] }, { all: [next] });
  assert.equal(ahead.outLeft, 1);
  assert.equal(ahead.left, 0);
  const soon = app.dashPaceChips({ starters: [out] }, { all: [next] });
  assert.match(soon, /<span class="muted">0<\/span><span class="pc-out">1<\/span><\/span>/);
  assert.match(soon, /1 to come for starters marked Out/);
  assert.ok(!/pc-out/.test(app.dashPaceChips({ starters: [{ ...out, status: '' }] }, { all: [next] })), 'not Out: in to come');
  // his own line, This period: played/missed/left, green/red/black; an Out player's games to come counted (he may be back)
  const C = { D: { all: [d, next] }, dates: [d], range: 'week', today: '2026-10-26' };
  const cell = app.dashCell(C, out, false, true);
  assert.match(cell, /<span class="pos-good">0<\/span><i class="mu-gl-dot">·<\/i><span class="pos-bad">1<\/span><i class="mu-gl-dot">·<\/i><span>1<\/span><\/span>/);
  assert.match(app.dashCell(C, out, true, true), /<span>1<\/span><i class="mu-gl-dot">·<\/i><span class="pos-bad">1<\/span><i class="mu-gl-dot">·<\/i><span class="pos-good">0<\/span><\/span>/, "the opponent's mirrored");
  assert.match(cell, /0 played, 1 missed \(out or didn't play\), 1 left/, 'which is which, in its tip');
});

test("a points league's shooting is one bubble a pair (10/19 FG, not FGM and FGA apart); category leagues' too", async () => {
  const line = { min: 34, pts: 27, reb: 8, tpm: 3, tpa: 7, fgm: 10, fga: 19, ftm: 4, fta: 5, gp1: 1 };
  const text = html => ` ${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const L = await app.useLeague(ESPN); // scores FGM, FGA, FTM, FTA and 3PM (not 3PA)
  const was = L.points;
  try {
    const chips = text(app.lineChips(line));
    for (const s of [' 10/19 FG ', ' 4/5 FT ', ' 3 3PM ']) assert.ok(chips.includes(s), `${s} in${chips}`);
    assert.ok(!/FGM|FGA|FTM|FTA|3PA/.test(chips), chips);
    assert.match(app.fullLine(line, false).join(' · '), /10\/19 FG · 4\/5 FT/, 'the recap and its picture too');
    assert.match(app.fullLine({ ...line, fgm: 20, fga: 38, gp1: 2 }, true).join(' · '), /10\.0\/19\.0 FG/, 'a week: per game');
    // makes with misses are a pair too; a pair's two halves are never shown apart
    const { fga, ...rest } = was;
    L.points = { ...rest, tpa: -0.5, fgmi: -fga };
    const pairs = text(app.lineChips(line));
    for (const s of [' 10/19 FG ', ' 3/7 3PM ']) assert.ok(pairs.includes(s), `${s} in${pairs}`);
    assert.ok(!/miss|3PA|FGA/.test(pairs), pairs);
    // no attempts, no bubble
    assert.ok(!text(app.lineChips({ ...line, ftm: 0, fta: 0 })).includes(' FT '));
  } finally { L.points = was; }
  await app.useLeague(CATS9);
  const cats = text(app.lineChips(line));
  for (const s of [' 10/19 FG ', ' 4/5 FT ']) assert.ok(cats.includes(s), `${s} in${cats}`);
  assert.match(app.fullLine(line, false).join(' · '), /10\/19 FG · 4\/5 FT/);
  assert.match(app.fullLine({ ...line, fgm: 20, fga: 38, gp1: 2 }, true).join(' · '), /10\.0\/19\.0 FG \(\.526\)/);
});

test("the Dashboard's matchup: this matchup's days only", async () => {
  await app.loadBoxes();
  await app.useLeague(CATS9);
  useTeam(app.fxLeague().teams[0].id);
  const days = async iso => JSON.parse(JSON.stringify(await onDay(iso, () => app.dashDays())));
  // Monday before tip-off: the period that ended last night is still this one, as on Fantrax until the new one's first
  // game (7 PM ET): its last night is Yesterday, and no Today
  const mon = await days('2026-10-26');
  assert.equal(mon.today, null);
  assert.equal(mon.day, '2026-10-25');
  assert.equal(mon.week.length, 6, 'last period, all of it (Oct 20-25)');
  // from tip-off: last night was last week's matchup, so no Yesterday; it opens on today
  try {
    app.setClock('2026-10-26T19:00:00-04:00');
    const now = JSON.parse(JSON.stringify(app.dashDays()));
    assert.equal(now.today, '2026-10-26');
    assert.equal(now.day, null);
    assert.deepEqual(now.week, ['2026-10-26']);
    const m = app.dashMatchupCard();
    assert.ok(m.includes('class="on" data-action="dash-range" data-range="today"') && !m.includes('data-range="day"'));
  } finally { app.setClock(); }
  // Wednesday: yesterday is Tuesday
  assert.equal((await days('2026-10-28')).day, '2026-10-27');
  // a day without NBA games (Election Day): it opens on yesterday, and Today is still there to say so
  const ui = app.get('ui');
  try {
    await onDay('2026-11-03', () => {
      const m = app.dashMatchupCard();
      assert.ok(m.includes('class="on" data-action="dash-range" data-range="day"') && m.includes('data-range="today"'));
      ui.dashRange = 'today';
      assert.match(app.dashMatchupCard(), /No NBA games today\./);
    });
  } finally { ui.dashRange = null; }
  // the tab's new name
  assert.ok(app.tabList().some(([k, l]) => k === 'players' && l === 'Players'));
});

test("Matchup: Tomorrow joins the toggle once tonight's games are over, with who plays then and when", async () => {
  await app.loadBoxes();
  await app.useLeague(CATS9);
  useTeam(app.fxLeague().teams[0].id);
  const ui = app.get('ui'), live = app.get('live'), later = app.get('later'), was = live.games;
  const urls = [], realFetch = app.fetch;
  app.fetch = url => { urls.push(String(url)); return realFetch(url); };
  try {
    live.games = [];
    // Wednesday noon, games tonight not played yet: no Tomorrow
    await onDay('2026-10-28', () => assert.equal(app.dashDays().next, null));
    // Saturday Oct 24, every game final (the saved box scores): Sunday is in this period, so Tomorrow
    await onDay('2026-10-24', () => {
      const D = app.dashDays();
      assert.equal(D.next, '2026-10-25');
      let m = app.dashMatchupCard();
      assert.ok(m.includes('data-range="tomorrow"') && m.includes('>Tomorrow<') && !m.includes('class="on" data-action="dash-range" data-range="tomorrow"'), 'on the toggle, not picked');
      ui.dashRange = 'tomorrow';
      // until ESPN's schedule for that day answers: the opponent alone, never "Final"
      m = app.dashMatchupCard();
      assert.ok(urls.some(u => u.endsWith('scoreboard?dates=20261025')), "that day's scoreboard asked for");
      assert.ok(m.includes('class="on" data-action="dash-range" data-range="tomorrow"') && !m.includes('mu-cats') && !m.includes('>Final<'), m);
      const shown = [...m.matchAll(/data-action="player-detail" data-nba="(\d+)"/g)].map(x => +x[1]);
      assert.ok(shown.length && shown.every(id => app.playsOn(app.playerFromRaw(app.nbaById.get(id)), '2026-10-25')), "only who plays tomorrow");
      // with its tip-offs: when
      const teams = app.NBA.teams, start = new Date('2026-10-25T23:30:00Z');
      later.games.set('2026-10-25', Object.entries(teams).flatMap(([t, v]) => { return (v.dates || []).includes('2026-10-25') ? [{ d: '2026-10-25', home: t, away: 'OPP', hs: 0, as: 0, state: 'pre', start }] : []; }));
      m = app.dashMatchupCard();
      assert.ok(m.includes(app.fmtTime(start)), 'the tip-off');
    });
    // the night isn't over while a game is on
    await onDay('2026-10-24', () => {
      const g = app.get('BOX'), [k] = [...g.finals].filter(x => x.startsWith('2026-10-24 '));
      g.finals.delete(k);
      try { assert.equal(app.dashDays().next, null); } finally { g.finals.add(k); }
    });
  } finally { live.games = was; ui.dashRange = null; app.fetch = realFetch; later.games.clear(); later.asked.clear(); }
});

test("the Matchup card's full-screen button, in place of its (i)", async () => {
  await app.loadBoxes();
  await app.useLeague(CATS9);
  useTeam(app.fxLeague().teams[0].id);
  const ui = app.get('ui');
  try {
    await onDay('2026-10-28', () => {
      const m = app.dashMatchupCard();
      assert.ok(m.includes('data-action="dash-full" aria-pressed="false"') && !m.includes('class="info-btn"'));
      assert.ok(!m.includes('mu-card full'));
      assert.ok(!m.includes('mu-ph'), 'round photos off full screen');
      for (const r of ['today', 'day', 'week']) {
        ui.dashRange = r;
        ui.dashFull = true;
        const f = app.dashMatchupCard();
        assert.ok(f.includes('class="card mu-card full"') && f.includes('aria-pressed="true"'), `full screen on ${r}`);
      }
      // full screen: each player's full photo, as on his card; one that wouldn't load is drawn as the round one from then on
      const f = app.dashMatchupCard(), src = (f.match(/class="pc-photo mu-ph"[^>]*>(?:<img class="pc-logo"[^>]*>)?<img class="pc-shot" src="([^"]+)"/) || [])[1];
      assert.ok(src && !/decoding="async"/.test(f.split(src)[1].split('>')[0]), 'his full photo, shown as soon as it is in on a redraw');
      app.get('shotMiss').add(src);
      try {
        const g = app.dashMatchupCard();
        assert.ok(!g.includes(`src="${src}"`) && g.includes('mu-ph no-shot'));
      } finally { app.get('shotMiss').delete(src); }
    });
  } finally { ui.dashRange = null; ui.dashFull = false; }
});

test("the opponent's injured reserve: in the IR row, not on their bench or in their projection", async () => {
  const L = await app.useLeague(CATS9);
  const S = app.get('state'), saved = S.opp;
  try {
    const side = app.fxTeamSide(L.teams[1].id);
    const [a, b] = side.players;
    S.opp = { name: side.name, fxId: L.teams[1].id, players: side.players, starters: side.starters, il: [b.id] };
    const act = app.oppActive().map(p => p.id);
    assert.ok(act.includes(a.id) && !act.includes(b.id), 'their IR player is apart');
    S.opp = { ...S.opp, il: undefined };
    assert.deepEqual([...app.oppIlIds()], side.il, "a side saved before: their league's IR");
  } finally { S.opp = saved; }
  assert.match(app.slotBadge('IL'), />IR</, 'called IR');
});

test("a player's game on the Matchup tab is in a bubble, as on Fantrax: DET 144 @ WAS 140, a final green or red for his team", async () => {
  await app.useLeague(CATS9);
  await app.loadBoxes();
  const box = app.get('BOX'), live = app.get('live'), ui = app.get('ui'), was = live.games;
  // a player with a finished game, for the team he's on now
  const p = app.nbaPlayers().find(x => (box.byPlayer.get(x.nbaId) || []).some(g => g[3] === x.team));
  const d = box.byPlayer.get(p.nbaId).find(g => g[3] === p.team)[0], s = box.scores.get(`${d} ${p.team}`);
  try {
    live.games = [];
    // no "F": a final is tinted for his team's win or loss
    const won = s.home === p.team ? s.hs > s.as : s.as > s.hs;
    assert.equal(app.dashGame(p, d), `<span class="game-pill ${won ? 'gp-w' : 'gp-l'}">${s.away} ${s.as} @ ${s.home} ${s.hs}</span>`);
    box.scores.set(`${d} ${p.team}`, { ...s, hs: s.as, as: s.hs });
    try { assert.match(app.dashGame(p, d), new RegExp(`^<span class="game-pill ${won ? 'gp-l' : 'gp-w'}">`), 'the other result, the other color'); }
    finally { box.scores.set(`${d} ${p.team}`, s); }
    ui.hideScores = true; // no color either: it would give the result away
    assert.equal(app.dashGame(p, d), `<span class="game-pill">${s.home === p.team ? `vs ${s.away}` : `@${s.home}`} · Final</span>`, 'scores hidden: the opponent');
    ui.hideScores = false;
    // on now: the score in one piece, then the clock (on a phone only the clock goes to a second line)
    live.games = [{ d, home: s.home, away: s.away, hs: 88, as: 80, state: 'in', detail: '4:12 - 3rd', period: 3, clock: 252, start: new Date() }];
    assert.match(app.dashGame(p, d), new RegExp(`^<span class="game-pill"><span class="gp-part">${s.away} 80 @ ${s.home} 88</span> <span class="gp-part"><span class="lv-dot"[^>]*></span>Q3 4:12</span></span>$`));
    // before it: where and when
    live.games[0].state = 'pre';
    assert.match(app.dashGame(p, d), /^<span class="game-pill">(vs [A-Z]{2,3}|@[A-Z]{2,3}) \d/);
  } finally { live.games = was; ui.hideScores = false; }
});

test("Matchup: the dot by a game's clock is solid while he's on the floor, light while he's on the bench or between periods", async () => {
  await app.useLeague(CATS9);
  await app.loadBoxes();
  const live = app.get('live'), was = live.games, day = '2026-10-28';
  // ESPN's box score marks the five on the floor of each team `active`
  const sm = JSON.parse(readFixture('espn/live/summary-401909881.json'));
  for (const t of sm.boxscore.players) t.statistics[0].athletes.forEach((a, i) => { a.active = i < 5; });
  const floor = app.espnFloor(sm);
  assert.ok(floor.size >= 8 && floor.size <= 10, `five a team, matched to NBA ids: ${floor.size}`);
  // a game on now: one player on the floor, his teammate on the bench
  const p = app.nbaPlayers().find(x => (app.get('teamDates').get(x.team) || new Set()).has(day));
  const mate = app.nbaPlayers().find(x => x.team === p.team && x.nbaId !== p.nbaId);
  const g = { id: 'floor-test', d: day, home: p.team, away: 'ZZZ', hs: 50, as: 48, state: 'in', clock: 300, detail: '5:00 - 2nd', period: 2, start: new Date() };
  try {
    live.games = [g];
    live.floor.set(g.id, new Set([p.nbaId]));
    await onDay(day, () => {
      assert.equal(app.onFloor(p, day), true);
      assert.equal(app.onFloor(mate, day), false);
      const C = { D: { all: [day] }, dates: [day], range: 'day', today: day, hasOpp: true };
      const on = app.dashCell(C, p, false, true), off = app.dashCell(C, mate, false, true);
      assert.match(on, /<span class="gp-part"><span class="lv-dot" title="On the floor now" aria-label="On the floor now"><\/span>Q2 5:00<\/span>/);
      assert.match(off, /<span class="lv-dot out" title="On the bench now"[^>]*><\/span>Q2 5:00/);
      assert.ok(!/class="mu-p[^"]*live/.test(on + off), 'no green rows');
      // the Players tab too (its rows have the data's player, raw.id, not a row's nbaId): on the floor or on the bench, as on the Matchup
      assert.match(app.liveStatus(app.nbaById.get(p.nbaId), day), /^<span class="lv-dot" title="On the floor now"/);
      assert.match(app.liveStatus(app.nbaById.get(mate.nbaId), day), /^<span class="lv-dot out" title="On the bench now"/);
      // This period's "on now" dot on the Players tab is the same one
      assert.equal(app.liveDot(app.nbaById.get(mate.nbaId), day), '<span class="lv-dot out" title="On the bench now" aria-label="On the bench now"></span>');
      assert.ok(app.liveDot(app.nbaById.get(p.nbaId), day).includes('title="On the floor now"'));
      // between periods (the five who ended one) and after the buzzer: not known
      Object.assign(g, { detail: 'Halftime', clock: 0 });
      assert.equal(app.onFloor(p, day), null);
      assert.match(app.dashCell(C, p, false, true), /<span class="lv-dot out" title="Between periods"[^>]*><\/span>Half</, 'nobody plays at the half: light, and Half');
      Object.assign(g, { detail: '12:00 - 3rd', clock: 720 });
      assert.equal(app.onFloor(p, day), true, 'the third quarter under way');
      g.state = 'post';
      assert.equal(app.onFloor(p, day), null);
      // a game whose box score hasn't been read: not known either
      g.state = 'in';
      live.floor.delete(g.id);
      assert.equal(app.onFloor(p, day), null);
    });
  } finally { live.games = was; live.floor.delete(g.id); }
});

test("Live, the page opened: lineups that may have changed and today's tip-offs are waited for, not drawn old and corrected a second later", async () => {
  const a = loadApp();
  await a.ready();
  await a.switchLeague(POINTS);
  a.adoptTeam(a.fxLeague().teams[0].id);
  a.commit();
  quiet(a);
  const KEY = 'league-layer-fantrax-v2', saved = {};
  for (let i = 0; i < a.localStorage.length; i++) { const k = a.localStorage.key(i); saved[k] = a.localStorage.getItem(k); }
  // (the clock: Monday 8 PM, the week's lineups locked at its first game an hour before)
  const open = async (minutesOld, liveWaits = 60e3) => {
    const all = JSON.parse(saved[KEY]);
    all[POINTS].at = a.Date.now() - minutesOld * 60e3;
    all[POINTS].res.league.teams.forEach(t => { t.name = 'As kept'; });
    const b = loadApp({ ...saved, [KEY]: JSON.stringify(all) }, { liveWaits }), real = b.fetch, held = { league: [], scores: [] };
    b.fetch = (u, i) => {
      const k = String(u).includes('/fxea/general/') ? 'league' : /\/live\/|scoreboard/.test(String(u)) ? 'scores' : null;
      return k && held[k] ? new Promise(r => held[k].push(() => r(real(u, i)))) : real(u, i);
    };
    const letGo = k => { const l = held[k]; held[k] = null; l.forEach(f => f()); };
    await b.ready();
    assert.equal(held.scores.length, 1, 'the scores are asked for along with the box scores, not after them');
    await b.loadBoxes();
    return { b, letGo, card: () => b.viewDashboard(), scored: async () => { for (let i = 0; i < 200 && !b.get('live').at; i++) await new Promise(r => setTimeout(r, 10)); assert.ok(b.get('live').at); } };
  };
  const waiting = /<div class="dash-grid">\s*<div class="card"><div class="empty loading" role="status"><svg class="ll-loader"(?:(?!<\/svg>).)*<\/svg><span class="sr-only">Loading<\/span><\/div><\/div>\s*<\/div>$/; // the mark alone, no words
  let p = await open(7 * 60);
  try {
    assert.match(p.card(), waiting);
    p.letGo('scores');
    await p.scored();
    assert.match(p.card(), waiting, 'the scores in, the lineups from before the lock not yet');
    p.letGo('league');
    assert.equal(await p.b.get('leagueBehind'), true);
    assert.match(p.card(), /mu-board/);
    assert.ok(!p.card().includes('As kept'), 'the league as it is now');
  } finally { quiet(p.b); }
  // read since the lock: its lineups can't have changed, so only the scores are waited for
  p = await open(40);
  try {
    assert.equal(p.b.get('behindId'), POINTS);
    assert.match(p.card(), waiting);
    p.letGo('scores');
    await p.scored();
    assert.match(p.card(), /As kept/);
  } finally { p.letGo('league'); await p.b.get('leagueBehind'); quiet(p.b); }
  // the browser's pageshow, before the sport's data is in: no update yet, as without the schedule today seems to have no games
  const c = loadApp(saved), asked = [], net = c.fetch;
  c.fetch = (u, i) => { asked.push(String(u)); return net(u, i); };
  assert.equal(c.get('NBA'), null);
  c.startLive();
  assert.deepEqual([asked.filter(u => /\/live\/|scoreboard/.test(u)), c.get('live').busy, c.get('live').tried || 0], [[], false, 0]);
  await c.ready();
  quiet(c);
  // neither answering: what's here is drawn after a few seconds
  p = await open(7 * 60, 1500);
  try {
    assert.match(p.card(), waiting);
    await new Promise(r => setTimeout(r, 1700));
    assert.match(p.card(), /As kept/);
  } finally { p.letGo('scores'); p.letGo('league'); await p.b.get('leagueBehind'); await p.scored(); quiet(p.b); }
});
