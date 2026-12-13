const { test, assert, sharedApp, CATS9, POINTS, useTeam } = require('./helpers');

let app;
test.before(async () => { app = await sharedApp(); });

test("Builds: each team's chance in each category against the league, punts, and the tab only in category leagues", async () => {
  const L = await app.useLeague(CATS9);
  const me = L.teams.find(t => /SGA/.test(t.name));
  useTeam(me.id);
  assert.ok(app.tabList().some(t => t[0] === 'builds'), 'a head-to-head category league has the tab');
  const M = app.buildModel();
  assert.equal(M.n, L.teams.length);
  assert.equal(M.cats.map(c => c.key).join(), app.scoreCats().map(c => c.key).join(), "the league's categories, in its order");
  for (const t of M.teams) {
    assert.equal(t.core.length, app.get('state').slots.length, 'as many players as a lineup starts');
    assert.ok(t.P.every(p => p >= 0 && p <= 1));
    assert.equal(t.punts.map(c => c.key).join(), M.cats.filter((c, i) => t.P[i] < app.BUILD_PUNT).map(c => c.key).join());
  }
  // every week's category has a winner: each category's shares over the teams add up to half the teams
  M.cats.forEach((c, i) => assert.ok(Math.abs(app.sum(M.teams.map(t => t.P[i])) - M.n / 2) < 1e-6, c.key));
  // a team made stronger in blocks beats more of the league there, and the rest no differently
  const blk = M.cats.findIndex(c => c.key === 'blk'), T = M.teams[0], was = T.P[blk];
  const P2 = M.cats.map((c, i) => app.sum(M.teams.filter(o => o !== T).map(o => app.phi(app.WEEK_GAMES / 0.4 * (T.T[i] + (i === blk ? 0.2 : 0) - o.T[i])))) / (M.n - 1));
  assert.ok(P2[blk] > was + 0.05 && P2.every((p, i) => i === blk || Math.abs(p - T.P[i]) < 1e-9));

  const html = app.viewBuilds();
  assert.equal((html.match(/<tr( class="me-row")?><td><b>/g) || []).length, M.n, 'a row a team');
  assert.equal((html.match(/class="me-row"/g) || []).length, 1, 'yours marked');
  const shown = [...html.matchAll(/data-action="team-card" data-team="([^"]+)"/g)].map(m => m[1]).slice(0, M.n);
  assert.equal(shown.join(), app.sortDesc(M.teams, t => t.E).map(t => t.id).join(), 'most categories first');
  app.actions['build-sort']({ dataset: { key: String(blk) } });
  try {
    const byBlk = [...app.viewBuilds().matchAll(/data-action="team-card" data-team="([^"]+)"/g)].map(m => m[1]).slice(0, M.n);
    assert.equal(byBlk.join(), app.sortDesc(M.teams, t => t.P[blk]).map(t => t.id).join(), 'a category: most of the league beaten first');
  } finally { app.get('ui').buildSort = { key: 'cats', dir: 1 }; }

  // not in a points league (nor roto, hockey or football: their soonTabs)
  await app.useLeague(POINTS);
  assert.ok(!app.tabList().some(t => t[0] === 'builds'));
  assert.ok(app.SPORTS.nhl.soonTabs.includes('builds') && app.SPORTS.nfl.soonTabs.includes('builds'));
});

test('Trade fits: 1-for-1 swaps that add to both builds, opened in Trades', async () => {
  const L = await app.useLeague(CATS9);
  const me = L.teams.find(t => /SGA/.test(t.name));
  useTeam(me.id);
  const M = app.buildModel();
  assert.equal(M.fits.length, M.n - 1, 'every other team');
  const ideas = M.fits.flatMap(f => f.ideas.map(x => ({ ...x, B: f.B })));
  assert.ok(ideas.length, 'some swap fits both');
  const A = M.teams.find(t => t.id === me.id);
  for (const f of M.fits) {
    assert.ok(f.ideas.length <= app.BUILD_IDEAS);
    const ids = f.ideas.flatMap(x => [x.give.nbaId, x.get.nbaId]);
    assert.equal(new Set(ids).size, ids.length, 'no player in two of a team\'s swaps');
    for (const x of f.ideas) {
      assert.ok(x.ga >= app.BUILD_GAIN && x.gb >= app.BUILD_GAIN, 'both teams gain');
      assert.ok(A.side.players.some(p => p.nbaId === x.give.nbaId) && f.B.side.players.some(p => p.nbaId === x.get.nbaId), 'yours for theirs');
    }
  }
  assert.ok(M.fits.every((f, i) => !i || f.best <= M.fits[i - 1].best), 'the best fits first');

  const html = app.viewBuilds();
  assert.ok(html.includes('<h2>Trade fits'), 'the card');
  const x = ideas[0];
  assert.ok(html.includes(`data-action="build-trade" data-to="${x.B.id}" data-give="${x.give.nbaId}" data-get="${x.get.nbaId}"`));
  assert.ok(!/\b(fair|you win|even trade)\b/i.test(html), 'no verdict on a trade (the owner\'s rule)');
  // Open in Trades: the swap in Trades' pickers, from your side
  const ui = app.get('ui');
  app.actions['build-trade']({ dataset: { to: x.B.id, give: String(x.give.nbaId), get: String(x.get.nbaId) } });
  app.viewTrade();
  assert.equal(ui.tradeTeam, x.B.id);
  assert.deepEqual([...ui.tradeGive].map(id => app.byId(id).nbaId), [x.give.nbaId]);
  assert.deepEqual([...ui.tradeGet], [String(x.get.nbaId)]);
  ui.tradeGive.clear(); ui.tradeGet.clear();
});
