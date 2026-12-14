const { test, assert, sharedApp, readFixture, CATS9, ESPN, useTeam, between, answer } = require('./helpers');

let app;
test.before(async () => { app = await sharedApp(); });

test('weekly recap: every final of a finished week, the standouts, and a message to share', async () => {
  const L = await app.useLeague(CATS9);
  const ui = app.get('ui');
  useTeam(L.teams[0].id);
  ui.tab = 'recap';
  try {
    app.viewRecap(); // starts loading the week's lineups and box scores
    await new Promise(r => setTimeout(r, 20));
    const html = app.viewRecap();
    assert.match(html, /Period 1 recap/);
    const X = app.get('recaps').get(`${L.id}|1`);
    assert.equal(X.games.length, L.matchups['1'].length, 'every matchup');
    // every view drawn: Combined (the highlights), Players and Fantasy teams
    const view = v => { ui.recapView = v; try { return app.viewRecap(); } finally { ui.recapView = 'all'; } };
    const players = view('players'), teams = view('teams'), every = html + players + teams;
    // no emoji anywhere in the recap (the owner's ask); each player standout a card with his small round photo, as the
    // other standouts' faces, never the big one (the owner's ask, Nov 2026)
    assert.ok(!/\p{Extended_Pictographic}/u.test(every), 'no emoji on the tab');
    // the big photo only on Combined's Best period and Worst period (the owner's ask, Nov 28, 2026), each with the
    // next four's small photos stacked under, their place, name and number on hovering one; every other player his round photo
    assert.equal((html.match(/class="pc-photo rx-ph/g) || []).length, 2, 'two big photos');
    assert.ok(!(players + teams).includes('pc-photo'), 'none on the other views');
    assert.match(html, new RegExp(`class="pc-photo rx-ph[^"]*" data-photo="${X.mvp.p.nbaId}"`), "his big photo, which opens his card");
    assert.match(players, new RegExp(`class="rx-hrow"><span class="hs[^"]*" style="width:44px;height:44px[^"]*" data-photo="${X.mvp.p.nbaId}"`), "the player's round photo, which opens his card");
    assert.ok(X.mvpNext.length === 4 && X.mvpNext.every((x, i) => x !== X.mvp && x.v <= (i ? X.mvpNext[i - 1].v : X.mvp.v)), 'the next four best');
    assert.ok(X.brickNext.length === 4 && X.brickNext.every(x => x !== X.brick && x.line.gp1 >= 2 && x.v / x.line.gp1 >= X.brick.v / X.brick.line.gp1), 'the next four worst');
    assert.equal((html.match(/class="rx-next-faces"/g) || []).length, 2);
    assert.match(html, new RegExp(`data-tip="2nd: ${app.esc(app.esc(X.mvpNext[0].p.name))}, [^"]*: [\\d.]+ VAL, \\d G" style="z-index:4"><span class="hs`));
    // 2nd on top of 3rd and so on (the owner's ask)
    assert.ok(html.includes('style="z-index:4"') && html.includes('style="z-index:1"'), '2nd on top');
    // Combined: the highlights (the owner's picks, Nov 28, 2026): the Best period beside the Worst period, the
    // Best game beside the Worst game, then the bench regret, the closest win and the category king; the best and
    // worst team as their all-play records in the results
    assert.equal(app.recapItems(X).map(x => x.label).join(), 'Best period,Worst period,Best game,Worst game,Bench regret,Closest win');
    assert.equal((html.match(/class="rx-pair"/g) || []).length, 2);
    // kept short (the owner's ask, Nov 2026): his name with one initial, his fantasy team, a week's games beside the
    // award, no NBA team, positions or minutes, a week's percentages without makes/attempts (a game's keep them)
    const mvpCard = html.slice(html.indexOf('Best period'), html.indexOf('</article>', html.indexOf('Best period')));
    assert.ok(mvpCard.includes(`· ${X.mvp.line.gp1} G</span>`) && mvpCard.includes(`>${app.esc(app.shortName(X.mvp.p.name))}</button><span class="rx-team">`), 'short name, team after it');
    assert.ok(!html.includes('rx-meta') && !mvpCard.includes('class="pt ') && !mvpCard.includes('data-action="sport-team"') && !mvpCard.includes(' MIN') && !/\d\/\d/.test(mvpCard), 'no NBA team, positions, minutes or a week\'s makes/attempts');
    const gameCard = players.slice(players.indexOf('Best game'), players.indexOf('</article>', players.indexOf('Best game')));
    assert.ok(gameCard.includes(` ${X.game.line.fgm}/${X.game.line.fga}`), "a game's makes/attempts kept");
    // a game's card shows his minutes; a period's the games he missed while starting, as Street clothes counts them (the owner's ask, Dec 14, 2026)
    assert.ok(gameCard.includes(`<b>${Math.round(X.game.line.min)}</b> MIN`), "a game's minutes");
    const missedOf = new Map(X.missed.map(x => [`${x.tid}|${x.nba}`, x.games]));
    assert.ok([X.mvp, ...X.mvpNext, X.brick, ...X.brickNext].every(x => Number.isInteger(x.missed) && x.missed >= 0 && x.missed <= 7 && (!missedOf.has(`${x.tid}|${x.p.nbaId}`) || x.missed === missedOf.get(`${x.tid}|${x.p.nbaId}`))), "a period's games missed while starting");
    // one who missed games: played of scheduled, in red, as the Matchups tab's finished periods (the owner's ask)
    assert.equal(mvpCard.includes(`<span class="rx-miss" data-tip="Played ${X.mvp.line.gp1} of his team&amp;#39;s ${X.mvp.line.gp1 + X.mvp.missed} games while starting">${X.mvp.line.gp1}/${X.mvp.line.gp1 + X.mvp.missed} G</span>`), X.mvp.missed > 0);
    assert.equal(app.perTag({ per: 2, missed: 3 }), '2/5 G');
    assert.equal(app.perTag({ per: 4, missed: 0 }), '4 G');
    // the finals agree with Fantrax's standings (week 1 is the only finished week)
    for (const g of X.games) {
      const ra = L.standings.find(r => r.id === g.a);
      assert.equal(g.margin > 0 ? 'win' : 'tie', ra.w ? 'win' : ra.l ? 'loss' : 'tie', `${app.fxTeamName(g.a)} ${app.scoreLine(g.sc)} ${app.fxTeamName(g.b)}`);
    }
    assert.ok(X.games.every((g, i) => !i || g.margin <= X.games[i - 1].margin), 'biggest margin first');
    // the standouts are starters' numbers, valued as Performances values them
    assert.ok(X.mvp && X.mvp.v > 0 && X.game && X.game.line.gp1 === 1);
    assert.ok(X.game.v >= X.mvp.v / X.mvp.line.gp1, 'the best game beats the best week per game');
    // the brick did the least over the week, the dud had the worst single game
    assert.ok(X.brick && X.dud);
    assert.ok(X.brick.line.gp1 >= 2 && X.brick.v / X.brick.line.gp1 <= X.mvp.v / X.mvp.line.gp1 && X.dud.v <= X.game.v && X.dud.line.gp1 === 1);
    assert.ok(html.includes('Worst period') && players.includes('Worst game'));
    // Street clothes: games missed while starting, never more than his team played
    assert.ok(X.missed.every(x => x.games > 0 && x.games <= x.sched));
    if (X.missed.length) assert.ok(teams.includes('Street clothes') && teams.includes('while starting'));
    if (X.regret) assert.ok(X.regret.up > 0, 'a bench regret changes a result');
    // the results mark the week's best all-play record and the worst, every team tied included
    const recs = Object.values(X.rank.rec), vals = recs.map(a => a.w + a.t / 2);
    assert.ok(recs.every(a => a.w + a.l + a.t === L.teams.length - 1), 'against every other team');
    assert.deepEqual(Array.from(X.rank.top, String).sort(), recs.filter(a => a.w + a.t / 2 === Math.max(...vals)).map(a => String(a.tid)).sort());
    assert.deepEqual(Array.from(X.rank.bottom, String).sort(), recs.filter(a => a.w + a.t / 2 === Math.min(...vals)).map(a => String(a.tid)).sort());
    const results = html.split('class="rc-finals"')[1];
    // no Best / Worst badges and no Best or Worst period cards (the owner's ask, Nov 28, 2026): the records say it
    assert.ok(!every.includes('rc-badge') && !every.includes('rx-note"><div class="rx-body"><div class="rx-label"><span class="rx-award">Best period') && !every.includes('rx-note"><div class="rx-body"><div class="rx-label"><span class="rx-award">Worst period'), 'no badges, no team period cards');
    assert.match(results, /title="Best period in the league: \d+-\d+(-\d+)? against every other team"/);
    for (const label of ['Best period', 'Best game']) assert.ok(every.includes(label), label);
    const words = L.teams.reduce((t, tm) => t.split(app.esc(tm.name)).join(' '), every.replace(/<[^>]+>/g, ' ')); // (not a team's name: "BYE WEEK")
    assert.ok(!/\bweek/i.test(words) && !/\bweek/i.test(app.get('INFO').recap.join(' ')), 'the recap says period, never week (the owner\'s ask)');
    // the best and worst team's all-play record by its name, green and red, on every view with the results
    for (const [k, ids] of [['top', X.rank.top], ['bottom', X.rank.bottom]]) for (const tid of ids) {
      const a = X.rank.rec[tid], r = `(${a.w}-${a.l}${a.t ? `-${a.t}` : ''})`;
      assert.ok(results.includes(`<span class="rc-rec rc-${k}" title="`) && results.includes(`>${r}</span>`) && app.recapRecord(X, tid) === r, r);
    }
    assert.equal((results.match(/class="rc-rec /g) || []).length, X.rank.top.length + X.rank.bottom.length, 'only the best and worst');
    // the message: the standouts only (everyone has the results), each with its full line in the league's categories
    const text = app.recapText(L, X);
    assert.ok(text.startsWith(`${L.name} · Period 1 recap`) && !/\p{Extended_Pictographic}/u.test(text), text.slice(0, 80));
    assert.ok(!X.games.some(g => text.includes(`${app.fxTeamName(g.a)} ${app.scoreLine(g.sc)} ${app.fxTeamName(g.b)}`)), 'no results');
    assert.ok(text.includes('Best period: ') && !/<[a-z]/.test(text), 'plain text, no markup');
    for (const c of app.scoreCats()) assert.ok(text.includes(` ${c.pct ? c.label.replace('%', '') : c.label}`), `${c.label} in the lines`);
    assert.ok(app.recapText(L, X, 'players').includes(`${X.game.line.fgm}/${X.game.line.fga} FG`), 'shooting as makes/attempts');
    assert.ok(!/Biggest win/.test(text + html), 'not the biggest win');
    assert.ok(!every.includes('inl-p'), 'names without photos, in line with the text');
    assert.ok(app.recapUrl(L, 1).endsWith(`?league=${L.id}&period=1#recap`), app.recapUrl(L, 1));
    // the image: each player standout brings its player, team and stat line (stats kept whole: ' · ' between them)
    const items = app.recapItems(X), mvp = items.find(x => x.label === 'Best period');
    assert.ok(mvp.p.nbaId === X.mvp.p.nbaId && mvp.tid === X.mvp.tid && mvp.stats.includes(' · ') && mvp.stats.startsWith(`${X.mvp.line.gp1} G, per game: `));
    assert.ok(items.filter(x => !x.p).every(x => x.text && !x.stats), 'the others are a sentence');
    assert.match(app.recapFileName(L, X), /^[a-z0-9-]+-period-1\.png$/);
    // the Matchup tab doesn't point to it (the Recap tab is one tap away)
    assert.ok(!app.viewDashboard().includes('Week 1 recap'));
  } finally { ui.tab = 'dashboard'; }
  // leagues whose past lineups aren't read say so: ESPN football, Yahoo
  assert.ok(app.hasWeekLineups(L) && app.hasWeekLineups({ source: 'espn' }));
  assert.ok(!app.hasWeekLineups({ source: 'espn', sport: 'nfl' }) && !app.hasWeekLineups({ source: 'yahoo' }));
});

test('the recap\'s views: Combined the highlights, Players the player awards, Fantasy teams the team ones (the owner\'s ask)', async () => {
  const ui = app.get('ui');
  for (const id of [CATS9]) { // (a points league's: Sleeper's, tests/sleeper.test.js)
    const L = await app.useLeague(id);
    useTeam(L.teams[0].id);
    ui.tab = 'recap';
    try {
      app.viewRecap();
      await new Promise(r => setTimeout(r, 20));
      const X = app.get('recaps').get(`${L.id}|1`);
      assert.ok(X, `${id}: a recap`);
      const labels = v => app.recapItems(X, v).map(x => x.label);
      // Combined: the highlights, nothing else
      assert.ok(!labels('all').some(l => /average|Best (PG|SG|SF|PF|C|G|F)$|Street|Category king/.test(l)), labels('all').join());
      // Players: player awards only, each a player's card; the period's best and worst, above and below his season, a position's best
      const P = app.recapItems(X, 'players');
      assert.ok(P.length && P.every(x => x.p), 'every Players award is a player');
      assert.equal(labels('players').slice(0, 2).join(), 'Best period,Worst period');
      if (X.above) assert.ok(X.above.diff > 0 && X.above.v / X.above.line.gp1 > X.above.usual && X.above.line.gp1 >= 2);
      if (X.below) assert.ok(X.below.diff < 0 && X.below.line.gp1 >= 2);
      assert.ok(X.above || X.below, 'someone played off his season');
      for (const x of [X.above, X.below].filter(Boolean)) assert.match(P.find(i => i.p.nbaId === x.p.nbaId && i.tid === x.tid && /average/.test(i.label)).aside, /^[+−][\d.]+ (over|under) his -?[\d.]+ (VAL|FP) a game this season$/);
      const seen = new Set();
      for (const { label, x } of X.atPos) {
        const [, pos] = app.get('SPORT').recapPos.find(r => r[0] === label);
        assert.ok(x.p.pos.some(p => pos.includes(p)), `${label}: ${x.p.pos}`);
        assert.ok(x !== X.mvp && !seen.has(x), `${label}: not the Best period, no one twice`);
        seen.add(x);
      }
      assert.ok(X.atPos.length >= 4, 'the positions have their best');
      // a desktop's five (PG, SG, SF, PF, C), a phone's three broad ones (guard, forward, center): both drawn, the width shows one
      assert.ok(X.atPos.every(({ label }) => /^Best (PG|SG|SF|PF|C)$/.test(label)) && X.atPosPhone.every(({ label }) => /^Best (G|F|C)$/.test(label)));
      // each at a position of the lineup spot he filled that period (a C spot: a center, never a PF too), when Fantrax says
      const rp = app.pastWeeksOf(L, X.period).weeks.find(w => w.n === X.period.n), elig = app.get('SPORT').elig;
      let slotted = 0;
      for (const { label, x } of X.atPos) {
        const o = rp.owner.get(x.p.fid), want = label.replace('Best ', '');
        assert.ok(o && o.on, label);
        if (o.slot) { slotted++; assert.ok(o.slot === want || (elig[o.slot.toUpperCase()] || []).includes(want), `${label}: ${x.p.name} in the ${o.slot} spot`); }
      }
      assert.ok(slotted === X.atPos.length, "Fantrax's lineup spots, kept with the period's rosters");
      // a period saved on the device before the spots were kept is asked for again, once
      const KEY = 'league-layer-roster-weeks-v2', saved = JSON.parse(app.localStorage.getItem(KEY));
      const old = JSON.parse(JSON.stringify(saved));
      for (const items of Object.values(old[L.id].p[X.period.n])) items.forEach((it, i) => { items[i] = it.slice(0, 2); });
      app.localStorage.setItem(KEY, JSON.stringify(old));
      const again = await app.fetchRosterWeeks(L);
      const re = JSON.parse(app.localStorage.getItem(KEY))[L.id].p[X.period.n];
      assert.ok(Object.values(re).flat().every(it => it.length === 4) && again.find(w => w.n === X.period.n).owner.get(X.atPos[0].x.p.fid).slot, 'its spots read again');
      for (const { label, x } of X.atPosPhone) assert.ok(x !== X.mvp && app.get('SPORT').recapPosPhone.find(r => r[0] === label)[1].some(q => x.p.pos.includes(q)), label);
      // laid out as the owner picked (Nov 28, 2026): each best beside its worst, Best game and Worst game too,
      // the positions in one card; short cards, one number each (his whole line on hovering it), no stat lines
      const rows = app.recapPlayerRows(X);
      assert.equal(rows.filter(r => r.pair).map(r => r.pair.map(x => x && x.key).join('/')).join(), 'mvp/brick,game/dud,above/below');
      assert.equal(rows.find(r => r.pos).pos.length, X.atPos.length);
      ui.recapView = 'players';
      const ph = app.viewRecap();
      assert.equal((ph.match(/class="rx-pair"/g) || []).length, 3);
      assert.equal((ph.match(/class="rx-card rx-half"/g) || []).length, 6);
      assert.ok(ph.includes('Best at each position') && ph.includes('Best game') && ph.includes('Worst game'));
      // each card's stat line without his value (the owner's ask: VAL took the room); the positions in their colors, no number
      const cards = ph.split('class="rx-card rx-half"').slice(1).map(c => c.slice(0, c.indexOf('</article>')));
      assert.ok(cards.every(c => c.includes('class="rx-stats"') && / PTS</.test(c)), 'a stat line in every card');
      assert.ok(cards.filter(c => !/average/.test(c)).every(c => !/ VAL</.test(c)), 'no VAL but how far from his season');
      const poss = ph.slice(ph.indexOf('rx-poss rx-poss-wide'));
      assert.ok(ph.includes('rx-poss rx-poss-phone') && /class="pt pt-PG pc pc-/.test(poss) && /class="pt pt-G pc pc-/.test(ph) && !/rx-num| VAL</.test(poss.slice(0, poss.indexOf('</article>'))));
      assert.ok(!app.recapText(L, X, 'players').includes('Best guard'), "the text and the picture: a desktop's five");
      const above = ph.slice(ph.indexOf('Above his average'), ph.indexOf('</article>', ph.indexOf('Above his average')));
      assert.match(above, /<span data-tip="[^"]*over his[^"]*"><b>\+[\d.]+<\/b> VAL<\/span>/, 'how far over his season first, his season on hover');
      ui.recapView = 'all';
      // Fantasy teams: no player cards; bench regret, street clothes, the closest win, the category king (no Best or Worst
      // period: the results' records say it)
      const T = app.recapItems(X, 'teams');
      assert.ok(T.every(x => !x.p), 'no player cards');
      assert.ok(labels('teams').includes('Closest win') && !labels('teams').some(l => /period$/.test(l)), labels('teams').join());
      const close = T.find(x => x.label === 'Closest win');
      assert.ok(X.games.filter(g => g.won && g.margin > 0).every(g => g.margin >= X.nearest.margin));
      if (!app.isPoints()) {
        // its tightest category, one the winner won (the owner's ask: "won STL by 1"), and of the games as close in
        // categories, the one whose tightest category was tightest
        assert.match(close.text, /, by \d+ categor(y|ies)\. Closest category: \S+ by [\d.]+ \([\d.]+–[\d.]+\)$/);
        const t = X.nearest.tight;
        assert.ok(t && (t.c.neg ? t.x < t.y : t.x > t.y) && close.aside.startsWith('Closest category: '), close.aside);
        // Category king: the team ahead of every other in its category, by the most against that category's spread
        const k = X.king, kc = T.find(x => x.label === 'Category king');
        assert.ok(k && kc && kc.text.includes(k.c.label) && (k.c.neg ? k.v < k.next : k.v > k.next), kc && kc.text);
        assert.match(kc.text, /(had|shot) (the fewest \S+, )?[\d.]+ (\S+ )?[\d.]+ (more|fewer|better) than the next team \([\d.]+\)$/);
      }
      // the toggle, the view kept, the Players view without the results; the share follows the view
      assert.match(app.viewRecap(), /aria-label="Recap view"[^]*data-view="all" aria-pressed="true"/);
      for (const [v, results] of [['players', false], ['teams', true]]) {
        ui.recapView = v;
        const html = app.viewRecap();
        assert.ok(html.includes(`data-view="${v}" aria-pressed="true"`) && html.includes('class="rc-finals"') === results, v);
        assert.ok(!/undefined|NaN|\[object/.test(html.replace(/<[^>]*>/g, ' ')), `${v}: only real numbers`);
        const S = app.recapShare(L, X, v);
        assert.ok(S.text.startsWith(`${L.name} · Period 1 ${v === 'players' ? 'player' : 'team'} recap`) && S.url.endsWith(`&period=1&view=${v}#recap`), S.text.slice(0, 60));
        assert.match(S.file, new RegExp(`-period-1-${v}\\.png$`));
        // Team names: Hide, for posting outside the league: the Players view alone (the others name teams in their awards and
        // results); hidden, the popup offers no text or link and saves a file without the league's name
        assert.equal(!!S.canHide, v === 'players', v);
        const pop = anon => app.sharePopup({ ...S, anon, img: 'blob:x', w: 1080, h: 1600 });
        assert.equal(pop(false).includes('data-action="share-names"'), v === 'players', v);
        if (v === 'players') {
          assert.equal(S.anonFile, 'period-1-players.png');
          assert.ok(pop(false).includes('data-action="share-text"') && !pop(true).includes('data-action="share-text"'), 'no text and link when hidden');
          assert.ok(pop(true).includes('download="period-1-players.png"') && pop(true).includes('data-anon="1" aria-pressed="true"'));
        }
      }
      // Top games (Dec 6, 2026): the period's ten best games by starters, best first, a column each in his team's colors,
      // the best game's colors reaching furthest; no results; Team names Show / Hide in its share; its own file name
      ui.recapView = 'games';
      const tg = app.viewRecap();
      assert.ok(X.top.length === 10 && X.top[0] === X.game && X.top.every((x, i) => x.line.gp1 === 1 && x.date && (!i || x.v <= X.top[i - 1].v)), 'the ten best, best first');
      assert.equal((tg.match(/class="tg-col"/g) || []).length, 10);
      assert.ok(tg.includes('class="tg-row"') && tg.includes('--reach:1.00') && !tg.includes('class="rc-finals"'), 'the row, the best reaching furthest, no results');
      assert.ok(!/undefined|NaN|\[object/.test(tg.replace(/<[^>]*>/g, ' ')), 'only real numbers');
      assert.ok(tg.includes(`>${X.game.line.fgm}/${X.game.line.fga}</b><span>FG<`), 'shooting as makes/attempts');
      const G = app.recapShare(L, X, 'games');
      assert.ok(G.canHide && G.text.startsWith(`${L.name} · Period 1 top games`) && /\n\n#1: .+, \w{3} \d+.*: [\d.]+ VAL, /.test(G.text), G.text.slice(0, 120));
      assert.match(G.file, /-period-1-top-games\.png$/);
    } finally { ui.tab = 'dashboard'; ui.recapView = 'all'; }
  }
});

test("ESPN recap: a finished week from each of its days' lineups, asked for once and kept on the device", async () => {
  const L = await app.useLeague(ESPN);
  const ui = app.get('ui');
  // the fixtures' box scores end Oct 25, before this league's first week: its first matchup moved onto those days
  const n = L.periods[0].n, saved = L.periods[0];
  L.periods[0] = { n, start: '2026-10-20', end: '2026-10-25', lock: '2026-10-20T00:00:00', endAt: '2026-10-25T23:59:00' };
  const league = JSON.parse(readFixture(`espn/${ESPN}/league.json`));
  const asked = [];
  const realFetch = app.fetch;
  // ESPN's answer for a past day: the league's rosters as they stood (here: the same every day)
  app.fetch = (url, init) => {
    const day = String(url).match(/view=mRoster&scoringPeriodId=(\d+)$/);
    if (!day) return realFetch(url, init);
    asked.push(+day[1]);
    const body = JSON.stringify({ scoringPeriodId: +day[1], teams: league.teams.map(t => ({ id: t.id, roster: t.roster })) });
    return Promise.resolve({ ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) });
  };
  const players = app.NBA.players.map(r => [r, r.fx, r.pos]);
  app.applyFantraxLeague(await app.getLeague(ESPN, true)); // the players under their ESPN ids, as on the page
  L.periods[0] = app.fxLeague().periods[0] = { ...L.periods[0] };
  useTeam(L.teams[0].id);
  ui.tab = 'recap';
  try {
    assert.match(app.viewRecap(), /Loading the period's lineups from ESPN/);
    await new Promise(r => setTimeout(r, 30));
    const html = app.viewRecap();
    assert.match(html, new RegExp(`Period ${n} recap`));
    assert.deepEqual(asked.sort((a, b) => a - b), [1, 2, 3, 4, 5, 6], 'one request a day, ESPN numbering days from opening night');
    const X = app.get('recaps').get(`${L.id}|${n}`);
    assert.equal(X.games.length, L.matchups[n].length, 'every matchup');
    assert.ok(X.games.every(g => g.sc.me > 0 && g.sc.opp > 0 && g.sc.me >= g.sc.opp), 'scored from the box scores, winner first');
    assert.ok(X.mvp && X.game && X.mvp.line.gp1 >= 1);
    // a starter is anyone in a lineup slot: the bench and IR don't count
    const days = await app.espnWeekLineups(L, L.periods[0]);
    const t = league.teams[0], on = t.roster.entries.filter(e => ![12, 13].includes(e.lineupSlotId)).map(e => String(e.playerId)).sort();
    assert.deepEqual([...days[0].owner].filter(([, o]) => o.tid === String(t.id) && o.on).map(([f]) => f).sort(), on);
    assert.equal(days.length, 6);
    // finished days are kept: a later visit asks ESPN for nothing
    app.changed('league', L.id);
    app.get('recaps').clear();
    app.viewRecap();
    await new Promise(r => setTimeout(r, 30));
    assert.match(app.viewRecap(), new RegExp(`Period ${n} recap`));
    assert.equal(asked.length, 6);
    // only the week's days are read
    assert.ok(app.hasWeekLineups(L) && !app.hasLineupHistory(L), 'Awards and Season totals stay off: they need every day');
  } finally {
    app.fetch = realFetch; L.periods[0] = saved; ui.tab = 'dashboard';
    for (const [r, fx, pos] of players) { if (fx) r.fx = fx; else delete r.fx; r.pos = pos; }
    app.set('nbaCache', null);
    app.localStorage.removeItem('league-layer-espn-days-v1');
    app.changed('league', L.id);
    await app.useLeague(CATS9);
  }
});

test('a shared recap link: connects the league, asks for the team, then shows the recap', async () => {
  // &period= (a link shared before Nov 20, 2026 says &week=)
  for (const key of ['period', 'week']) {
  const L = await app.useLeague(CATS9);
  const state = app.get('state'), ui = app.get('ui');
  const was = { ...state }, loc = { search: app.location.search, hash: app.location.hash };
  app.history = { replaceState() { app.location.search = ''; } };
  Object.assign(state, { fxTeam: null, fxLeagueId: null, leagueStates: {}, savedLeagues: [], leagueChosen: false, demo: false });
  app.location.search = `?league=${L.id}&${key}=1`;
  app.location.hash = '#recap';
  app.route(); // as the page does on load, before the link is read
  try {
    await app.openSharedLink();
    assert.equal(app.location.search, '', 'the link is tidied away');
    assert.equal(ui.recapWeek, 1);
    assert.equal(app.currentLeagueId(), L.id);
    assert.ok(app.needsLanding(), 'pick your team first');
    assert.match(app.viewLanding(), /the period 1 recap a league mate shared/);
    app.actions['land-team']({ dataset: { id: L.teams[2].id } });
    assert.equal(state.fxTeam, L.teams[2].id);
    assert.equal(ui.tab, 'recap', 'then the recap');
    assert.equal(ui.afterPick, null);
  } finally {
    Object.assign(state, was);
    Object.assign(app.location, loc);
    ui.recapWeek = null; ui.tab = 'dashboard';
    const live = app.get('live'); clearTimeout(live.timer); live.timer = null;
    await app.useLeague(CATS9);
  }
  }
});
