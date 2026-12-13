// League Layer: the Builds tab: each fantasy team's category build, and 1-for-1 swaps that fit both sides' builds.
// The site loads js/*.js in order (see index.html); they share one scope, like one file.
'use strict';

// ----- Builds: head-to-head category leagues only (render.js's tabList) -----
// A team's build is its core: its best players by their season's value (teamCore, views.js: injured reserve left out), as
// many as a lineup starts, on the latest rosters (tradeSide, as Trades). Each category's strength T is the core's catWins
// added up, per game: catWins is a game's change to the category's win chance in an even matchup, so over a week
// (WEEK_GAMES a starter) team A beats team B in it with chance Φ(WEEK_GAMES × (T_A − T_B) ÷ 0.4). A cell is that chance
// against each other team, averaged: the share of the league it beats in that category in an average week. Equal games
// for everyone: a build, not a schedule.
const BUILD_PUNT = 0.15; // under this share of the league beaten: a punt
const BUILD_STRONG = 0.75;
const BUILD_GAIN = 0.02; // a swap must add at least this many expected categories a week to both teams (Dec 12, 2026: 0.1 left the owner's
// league with none: its best 1-for-1 swaps add 0.03-0.07 to each side)
const BUILD_IDEAS = 3; // swaps shown a team
let buildMemo = { key: '', M: null };
keep('sport', () => { buildMemo = { key: '', M: null }; });

const buildCats = () => { const W = winWeights(); return scoreCats().filter(c => !c.fp && W[c.key]); };

function buildModel() {
  const N = state.slots.length, cats = buildCats(), me = state.fxTeam;
  const teams = fxPickable().map(t => ({ id: t.id, name: t.name, side: tradeSide(t.id) })).filter(t => t.side.players.length);
  const ilNba = s => { const il = new Set(s.il); return s.players.filter(p => il.has(p.id)).map(p => p.nbaId).join('.'); };
  const key = [NBA.updated, basisNow(), cats.map(c => c.key).join(), N, me,
    ...teams.map(t => `${t.id}:${t.side.players.map(p => p.nbaId).join('.')}/${ilNba(t.side)}`)].join('|');
  if (buildMemo.key === key) return buildMemo.M;
  // (each player's categories and season value once: a side's players are new objects every draw, so by NBA id)
  const wins = new Map(), totals = new Map();
  const winsOf = p => wins.get(p.nbaId) || wins.set(p.nbaId, catWins(p)).get(p.nbaId);
  const rank = p => (totals.has(p.nbaId) ? totals.get(p.nbaId) : totals.set(p.nbaId, seasonTotal(nbaById.get(p.nbaId)).v).get(p.nbaId));
  const core = s => teamCore(s, N, rank);
  const vec = ps => cats.map(c => sum(ps.map(p => winsOf(p)[c.key] || 0)));
  const k = WEEK_GAMES / 0.4;
  // a team's chance in each category against every other team, averaged (over = other teams' strengths changed by a swap)
  const allPlay = (T, id, over) => {
    const others = teams.filter(o => o.id !== id);
    return cats.map((c, i) => (others.length ? sum(others.map(o => phi(k * (T[i] - ((over && over.get(o.id)) || o.T)[i])))) / others.length : 0.5));
  };
  for (const t of teams) { t.core = core(t.side); t.T = vec(t.core); t.raw = teamRaw(t.core); }
  for (const t of teams) {
    t.P = allPlay(t.T, t.id);
    t.E = sum(t.P);
    t.punts = cats.filter((c, i) => t.P[i] < BUILD_PUNT);
    t.strong = cats.filter((c, i) => t.P[i] >= BUILD_STRONG);
  }
  const M = { teams, cats, n: teams.length, fits: null };
  const A = teams.find(t => t.id === me);
  if (A && teams.length > 1) {
    // every 1-for-1 swap with each team (no one on injured reserve), both cores picked again after it
    const pool = s => { const il = new Set(s.il); return s.players.filter(p => !il.has(p.id) && p.nbaId != null); };
    const without = (s, out, add) => ({ players: [...s.players.filter(p => p !== out), add], il: s.il });
    M.fits = teams.filter(B => B !== A).map(B => {
      const found = [];
      for (const p of pool(A.side)) for (const q of pool(B.side)) {
        const aT = vec(core(without(A.side, p, q))), bT = vec(core(without(B.side, q, p)));
        const over = new Map([[A.id, aT], [B.id, bT]]);
        const aP = allPlay(aT, A.id, over), ga = sum(aP) - A.E;
        if (ga < BUILD_GAIN) continue;
        const gb = sum(allPlay(bT, B.id, over)) - B.E;
        if (gb >= BUILD_GAIN) found.push({ give: p, get: q, ga, gb, moves: aP.map((x, i) => x - A.P[i]) });
      }
      // the best for both first (the smaller gain of the two), no player in two of them
      const ideas = [], used = new Set();
      for (const x of sortDesc(found, x => Math.min(x.ga, x.gb) + 0.01 * (x.ga + x.gb))) {
        if (ideas.length >= BUILD_IDEAS) break;
        if (used.has(x.give.nbaId) || used.has(x.get.nbaId)) continue;
        used.add(x.give.nbaId); used.add(x.get.nbaId);
        ideas.push(x);
      }
      return { B, ideas, best: ideas.length ? Math.min(ideas[0].ga, ideas[0].gb) : 0 };
    });
    M.fits = sortDesc(M.fits, f => f.best);
  }
  buildMemo = { key, M };
  return M;
}

const buildPct = p => `${Math.round(p * 100)}%`;
const catNames = cs => cs.map(c => c.label).join(', ');

// The league's builds: a row a team, a column a category, each cell the share of the league it beats there in a week
function buildsCard(M) {
  const { teams, cats, n } = M, so = ui.buildSort;
  if (!['team', 'cats'].includes(so.key) && !cats[so.key]) { so.key = 'cats'; so.dir = 1; } // (a category another league had)
  const sortVal = t => (so.key === 'team' ? (t.name || '').toLowerCase() : so.key === 'cats' ? t.E : t.P[so.key]);
  const rows = sortRows(teams, sortVal, -so.dir); // (dir 1: biggest first, a name A to Z: as Categories won)
  const th = (key, label, cls = 'num', tip = '') => sortTh('build-sort', key, label, so, { cls, tip, down: so.dir > 0 });
  const rankOf = (t, i) => teams.filter(o => o.P[i] - t.P[i] > 1e-9).length + 1;
  return `<div class="card">
    <div class="card-head"><h2>Category builds ${infoBtn('builds')}</h2><span class="muted small">Each team's top ${state.slots.length}, against the rest of the league</span></div>
    <div class="table-wrap"><table class="cats-won builds">
      <thead><tr>${th('team', 'Team', '')}${th('cats', 'Cats', 'num', 'Categories it would win in an average week against a team from the league')}${cats.map((c, i) => th(i, c.label, 'num', `Share of the league it beats in ${c.label} in an average week`)).join('')}</tr></thead>
      <tbody>${rows.map(t => `<tr${t.id === myTeamId() ? ' class="me-row"' : ''}><td><b>${teamLink(t.id, esc(t.name || ''))}</b>${t.punts.length ? `<div class="muted small build-punts">Punting ${catNames(t.punts)}</div>` : ''}</td>
        <td class="num"><b>${fmt(t.E, 1)}</b></td>
        ${cats.map((c, i) => `<td class="num" style="${shadeProb(t.P[i])}" title="${c.label}: ${rawShown(c, t.raw)} a starter, ${ordinal(rankOf(t, i))} of ${n}">${buildPct(t.P[i])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
  </div>`;
}

// Your team's swaps that help both builds, team by team, the best fits first
function fitsCard(M) {
  if (!M.fits) return '';
  const me = M.teams.find(t => t.id === state.fxTeam);
  const chips = x => {
    const ms = M.cats.map((c, i) => ({ c, d: x.moves[i] })).filter(m => Math.abs(m.d) >= 0.03);
    const up = sortDesc(ms.filter(m => m.d > 0), m => m.d).slice(0, 3), down = sortDesc(ms.filter(m => m.d < 0), m => -m.d).slice(0, 2);
    return [...up, ...down].map(m => `<span class="fit-move ${m.d > 0 ? 'pos-good' : 'pos-bad'}" title="${m.c.label}: you'd beat ${buildPct(me.P[M.cats.indexOf(m.c)] + m.d)} of the league, from ${buildPct(me.P[M.cats.indexOf(m.c)])}">${m.d > 0 ? '+' : '−'}${m.c.label}</span>`).join('');
  };
  const idea = (B, x) => `<div class="fit-idea">
    <div class="fit-side"><span class="muted small">You give</span>${playerCell(x.give)}</div>
    <div class="fit-side"><span class="muted small">You get</span>${playerCell(x.get)}</div>
    <div class="fit-gain"><div><b class="pos-good">${signed(x.ga, 2)}</b> <span class="muted small">you</span> · <b>${signed(x.gb, 2)}</b> <span class="muted small">them</span></div>
      <div class="fit-moves">${chips(x)}</div>
      <button type="button" class="btn sm" data-action="build-trade" data-to="${esc(B.id)}" data-give="${x.give.nbaId}" data-get="${x.get.nbaId}">Open in Trades</button></div>
  </div>`;
  const withIdeas = M.fits.filter(f => f.ideas.length), none = M.fits.filter(f => !f.ideas.length);
  const about = t => [t.strong.length ? `strong in ${catNames(t.strong)}` : '', t.punts.length ? `punting ${catNames(t.punts)}` : ''].filter(Boolean).join(' · ');
  return `<div class="card" style="margin-top:16px">
    <div class="card-head"><h2>Trade fits ${infoBtn('fits')}</h2><span class="muted small">1-for-1 swaps that help both builds</span></div>
    ${withIdeas.length ? withIdeas.map(f => `<div class="fit-team"><h3 class="sub">${teamLink(f.B.id, esc(f.B.name || ''))}${about(f.B) ? ` <span class="muted small">${about(f.B)}</span>` : ''}</h3>${f.ideas.map(x => idea(f.B, x)).join('')}</div>`).join('')
      : '<div class="empty"><strong>No swaps found</strong>No 1-for-1 swap adds to both teams\' builds right now.</div>'}
    ${withIdeas.length && none.length ? `<p class="muted small fit-none">No 1-for-1 swap helps both builds with ${none.map(f => esc(f.B.name || '')).join(', ')}.</p>` : ''}
  </div>`;
}

function viewBuilds() {
  if (!NBA) return '';
  if (!fxLeague() || isPoints() || isRoto()) return `<div class="card"><div class="empty"><strong>Builds are for category leagues</strong>Head-to-head category leagues only.</div></div>`;
  const M = buildModel();
  if (M.n < 2) return `<div class="card"><div class="empty"><strong>No rosters yet</strong>Builds start once the league's teams have players.</div></div>`;
  return buildsCard(M) + fitsCard(M);
}
