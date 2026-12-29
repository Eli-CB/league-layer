// League Layer: the Awards tab: each award's standings, what made a team's number, and sharing them. What they count
// (pickups, missed starts, all-play records...) is in history.js, as the Recap and the team cards count some of it too.
// The site loads js/*.js in order (see index.html); they share one scope, like one file.
'use strict';

// ----- Season awards -----
// Every award comes from Fantrax's weekly lineups and the season's games (a past season's archived game
// log, or this season's box scores). Without both there are no awards.

// what a player added, in an award's breakdown
const awardAmount = p => fmtAmount(p.v);

// ----- What made a team's award number (Waiver Wire Wizard, Old), opened from its name -----
const awardDetails = new Map(); // "award|team" -> { title, html }, written as the awards draw
function awardRows(list, val, meta) {
  return `<ul class="aw-break">${list.map(p => `<li><div class="bplayer">${headshot({ nbaId: p.nba, name: p.name }, hsPx(32, 28))}<div class="bmain">${playerBtn(p.nba, p.name)}<div class="muted small">${meta(p)}</div></div></div><b class="aw-break-v">${val(p)}</b></li>`).join('')}</ul>`;
}
function waiverDetail(T, txt) {
  const ps = [...(T.waiverList || [])].sort((a, b) => b.v - a.v);
  if (!ps.length) return '<p class="muted">No pickups started yet.</p>';
  const meta = p => `${gamesTag(p.games)} · ${p.weeks} wk${p.weeks === 1 ? '' : 's'}`;
  const up = ps.filter(p => p.v > 0), down = ps.filter(p => p.v <= 0).reverse();
  return `<p class="aw-break-total"><b>${esc(txt)}</b> from ${ps.length} pickup${ps.length === 1 ? '' : 's'} who started</p>
    ${up.length ? `<h3 class="sub">Helped</h3>${awardRows(up.slice(0, 10), awardAmount, meta)}` : ''}
    ${down.length ? `<h3 class="sub">Hurt or did nothing</h3>${awardRows(down.slice(0, 10), awardAmount, meta)}` : ''}
    <p class="muted small">Games in the weeks each pickup started (G · weeks started).</p>`;
}
function heartDetail(T, txt) {
  const ws = T.heart || [];
  if (!ws.length) return '<p class="muted">No close losses yet.</p>';
  const score = x => (isPoints() ? `${fmtFp(-x.margin)} FP short` : `L ${x.wa}–${x.wb}`);
  return `<p class="aw-break-total"><b>${esc(txt)}</b> ${isPoints() ? 'by less than 5% of the winning score' : 'by a single category'}</p>
    <ul class="aw-break">${ws.map(x => `<li><div class="bmain"><b>Week ${x.n}</b> <span class="muted">${score(x)} vs ${esc(fxTeamName(x.opp))}</span>
      <div class="muted small">would have beaten ${fmt(x.beat, x.beat % 1 ? 1 : 0)} of ${x.of} teams that week</div></div></li>`).join('')}</ul>
    <p class="muted small">From the box scores, so a week can differ slightly from ${sourceName()}'s.</p>`;
}
function weekDetail(T, txt) {
  const W = T.bestWeek;
  if (!W) return '<p class="muted">No finished weeks yet.</p>';
  const rows = W.cats.map(c => `<li><div class="bmain"><b>${c.label}</b> <span class="muted">${c.rank === 1 ? 'best in the league' : `${ordinal(c.rank)} of ${W.of + 1}`}</span></div><b class="aw-break-v">${c.val}</b></li>`).join('');
  return `<p class="aw-break-total">Week ${W.n}: would have beaten <b>${fmt(W.beat, W.beat % 1 ? 1 : 0)} of ${W.of}</b> teams${isPoints() ? '' : `, ${signed(W.edge, 1)} categories a matchup on average`}. The real result: ${W.wa > W.wb ? 'won' : W.wa < W.wb ? 'lost' : 'tied'}${isPoints() ? '' : ` ${W.wa}–${W.wb}`} vs ${esc(fxTeamName(W.opp))}.</p>
    ${rows ? `<ul class="aw-break">${rows}</ul>` : ''}`;
}
function benchDetail(T, txt) {
  const ps = [...(T.benchList || [])].sort((a, b) => b.v - a.v).slice(0, 10);
  if (!ps.length) return '<p class="muted">No bench games yet.</p>';
  return `<p class="aw-break-total"><b>${esc(txt)}</b> from games played on the bench</p>
    ${awardRows(ps, awardAmount,p => `${gamesTag(p.games)} · ${p.weeks} wk${p.weeks === 1 ? '' : 's'} benched`)}
    <p class="muted small">Every game a player played in a week he wasn't in the starting lineup (games · weeks benched).</p>`;
}
function fanDetail(T) {
  const F = T.fan;
  if (!F) return '<p class="muted">No starts yet.</p>';
  const top = F.teams[0];
  return `<p class="aw-break-total"><b>${Math.round(top.share * 100)}%</b> of ${F.n} starts were ${esc(top.team)} players</p>
    <ul class="aw-break">${F.teams.slice(0, 5).map(x => `<li><div class="bplayer">${teamLogo(x.team, 24)}<div class="bmain"><b>${teamBtn(x.team)}</b><div class="muted small">${x.players.slice(0, 3).map(p => esc(nameShown(p.name, p.nba))).join(', ')}${x.players.length > 3 ? ` +${x.players.length - 3}` : ''}</div></div></div><b class="aw-break-v">${Math.round(x.share * 100)}%</b></li>`).join('')}</ul>
    <p class="muted small">A start is a player in the starting lineup for a week, counted for the ${SPORT.name} team he played for that week.</p>`;
}
const pickRows = list => awardRows(list, p => signed(p.gain, 0), p => `Rd ${p.round}, pick ${p.pick} · ranked ${ordinal(p.rank)}`);
function stealDetail(T) {
  const ps = [...(T.picksList || [])].sort((a, b) => b.gain - a.gain).slice(0, 5);
  return ps.length ? `<p class="aw-break-total">Its best picks against where each ranks among the draft's players over the season</p>${pickRows(ps)}` : '<p class="muted">No picks.</p>';
}
function bustDetail(T) {
  const ps = [...(T.picksList || [])].sort((a, b) => a.gain - b.gain).slice(0, 5);
  return ps.length ? `<p class="aw-break-total">Its worst picks against where each ranks among the draft's players over the season</p>${pickRows(ps)}` : '<p class="muted">No picks.</p>';
}
function managerDetail(T, txt) {
  const ws = T.weeksPlayed || [];
  if (!ws.length) return '<p class="muted">No finished weeks yet.</p>';
  const each = matchupScoring() === 'each' || !mostCatsWins(fxLeague().scoring);
  const res = x => (isPoints() ? (x.wa > x.wb ? 'W' : x.wa < x.wb ? 'L' : 'T') : `${x.wa > x.wb ? 'W' : x.wa < x.wb ? 'L' : 'T'} ${x.wa}–${x.wb}`); // a tied category counts half, as on the Dashboard
  const luck = x => x.res - x.exp; // a week's share of a win (or of the categories) above what the all-play said
  const rows = [...ws].reverse().map(x => `<li><div class="bmain"><b>Week ${x.n}</b> <span class="muted">${res(x)} vs ${esc(fxTeamName(x.opp))}</span>
      <div class="muted small">${each ? `${Math.round(x.exp * 100)}% of categories against everyone` : `would have beaten ${fmt(x.beat, x.beat % 1 ? 1 : 0)} of ${x.of}`}</div></div>
      <b class="aw-break-v ${luck(x) > 0.05 ? 'pos-good' : luck(x) < -0.05 ? 'pos-bad' : ''}">${signed(luck(x), 2)}</b></li>`).join('');
  return `<p class="aw-break-total"><b>${esc(txt)}</b>: ${esc(T.record)} against ${fmt(T.expW, 1)} expected from the all-play record</p>
    <ul class="aw-break">${rows}</ul>
    <p class="muted small">Each week: the real result, then how the team's totals did against every team. + is luck (won more than the week deserved), − bad luck. Results come from the box scores, so a week can differ slightly from ${sourceName()}'s.</p>`;
}
function draftDetail(T, txt) {
  const ps = [...(T.draftList || [])].sort((a, b) => b.v - a.v);
  if (!ps.length) return '<p class="muted">No picks to grade.</p>';
  const meta = p => `Rd ${p.round}, #${p.pick} · ${gamesTag(p.games)}${p.dropped ? ` · dropped wk ${p.dropped}` : ''}`;
  // the top half (10 at most) and the least of the rest (5 at most): every game adds, so few picks are below 0
  const best = ps.slice(0, Math.min(10, Math.ceil(ps.length / 2))), worst = ps.slice(best.length).reverse().slice(0, 5);
  return `<p class="aw-break-total"><b>${esc(txt)}</b> from ${ps.length} pick${ps.length === 1 ? '' : 's'}</p>
    ${best.length ? `<h3 class="sub">Best picks</h3>${awardRows(best, awardAmount, meta)}` : ''}
    ${worst.length ? `<h3 class="sub">Worst picks</h3>${awardRows(worst, awardAmount, meta)}` : ''}
    <p class="muted small">${isPoints() ? 'Fantasy points' : 'Value (VAL)'} from each pick's games until he was first dropped, through trades (round and pick · games).</p>`;
}
function streetDetail(T, txt) {
  const ps = [...(T.missedList || [])].sort((a, b) => b.games - a.games || a.sched - b.sched).slice(0, 10);
  if (!ps.length) return '<p class="muted">No starter has missed a game yet.</p>';
  if (isOneGame()) {
    return `<p class="aw-break-total"><b>${esc(txt)}</b> by ${T.missedN} starter${T.missedN === 1 ? '' : 's'}. ${T.missedN > 10 ? 'The 10 with the most:' : ''}</p>
    ${awardRows(ps, p => `${p.games} wk${p.games === 1 ? '' : 's'}`, p => `started ${p.sched} wk${p.sched === 1 ? '' : 's'}`)}
    <p class="muted small">Weeks he was in the starting lineup without playing a game while his ${SPORT.name} team did (out of his weeks starting).</p>`;
  }
  return `<p class="aw-break-total"><b>${esc(txt)}</b> missed by ${T.missedN} starter${T.missedN === 1 ? '' : 's'}. ${T.missedN > 10 ? 'The 10 who missed most:' : ''}</p>
    ${awardRows(ps, p => gamesTag(p.games), p => `out ${p.games} of ${p.sched} · ${p.weeks} wk${p.weeks === 1 ? '' : 's'}`)}
    <p class="muted small">Games his ${SPORT.name} team played without him in weeks he was in the starting lineup (out of his team's games those weeks · weeks he missed any).</p>`;
}
function uncDetail(T, txt) {
  const ps = [...(T.ageList || [])].sort((a, b) => b.moved - a.moved).slice(0, 10);
  if (!ps.length) return '<p class="muted">No starters with a birth date on record.</p>';
  return `<p class="aw-break-total">Starters' average age <b>${esc(txt)}</b>. These moved it most:</p>
    ${awardRows(ps, p => `${p.moved >= 0 ? '+' : '−'}${fmt(Math.abs(p.moved), 2)} yrs`, p => `age ${Math.floor(p.age)} · ${p.weeks} wk${p.weeks === 1 ? '' : 's'}`)}
    <p class="muted small">How much older (+) or younger (−) the team's average is with each player than without him (age · weeks started).</p>`;
}

function seasonAwards() {
  const L = fxLeague();
  const G = L.season ? gameLogs[L.season] : null;
  if (!L.weeks || !G) return null;
  const teams = fxPickable().map(t => ({ id: t.id, name: t.name }));
  const each = !isPoints() && (matchupScoring() === 'each' || !mostCatsWins(L.scoring));

  // Best manager: actual wins against an all-play record
  const allPlay = allPlayRecords(L, G, each);
  for (const T of teams) {
    const A = allPlay && allPlay[T.id];
    // (Sleeper basketball: the record over the weeks all-play counts, those whose real scores are known)
    const r = slpEstimated(L) ? (A && A.list.length ? { w: A.list.filter(x => x.res === 1).length, l: A.list.filter(x => x.res === 0).length, t: A.list.filter(x => x.res === 0.5).length } : null) : standingOf(T.id);
    if (!A || !r) continue;
    T.record = `${r.w}-${r.l}${r.t ? '-' + r.t : ''}`;
    T.expW = A.exp;
    T.allPct = A.pct;
    T.luck = r.w + r.t / 2 - A.exp;
    T.weeksPlayed = A.list;
  }
  // Week of the Year: each team's best week against everyone; Heartbreak Hotel: its losses by one category
  // (points leagues: by under 5% of the winning score)
  for (const T of teams) {
    const ws = (allPlay && allPlay[T.id] && allPlay[T.id].list) || [];
    if (!ws.length) continue;
    const b = ws.reduce((x, y) => (y.beat > x.beat || (y.beat === x.beat && y.edge > x.edge) ? y : x));
    const rivals = Object.values(allPlay).map(A => (A.list.find(x => x.n === b.n) || {}).s).filter(Boolean);
    const catRank = c => {
      const v = s => (c.pct ? (s[c.att] ? s[c.made] / s[c.att] : 0) : lineStat(s, c.key));
      const mine = v(b.s);
      return { label: c.label, val: c.pct ? fmtPct(mine) : fmt(mine, 0), rank: 1 + rivals.filter(s => (c.neg ? v(s) < mine : v(s) > mine) && Math.abs(v(s) - mine) > 1e-9).length };
    };
    T.bestWeek = { ...b, cats: isPoints() ? [] : scoreCats().map(catRank) };
    T.weekBeat = b.beat + b.edge / 100; // ranks by teams beaten, then the margin
    T.heart = ws.filter(x => (isPoints() ? x.margin < 0 && -x.margin < 0.05 * x.theirs : x.wb - x.wa > 0 && x.wb - x.wa <= 1));
    T.heartN = T.heart.length || null; // no close loss: not in the running
  }

  // Biggest punt and Even Steven: each category of the real season totals vs the league, in team-to-team spreads
  const real = pastSeasonTotals(L, G);
  const val = (T, c) => { const R = real[T.id] || { s: {} }; return c.pct ? (R.s[c.att] ? R.s[c.made] / R.s[c.att] : 0) : lineStat(R.s, c.key); };
  const cats = isPoints() ? [] : scoreCats();
  for (const c of cats) {
    const xs = teams.map(T => val(T, c));
    const m = sum(xs) / xs.length, sd = Math.sqrt(sum(xs.map(x => (x - m) ** 2)) / xs.length) || 1;
    teams.forEach((T, i) => { (T.z = T.z || {})[c.key] = ((xs[i] - m) / sd) * (c.neg ? -1 : 1); });
  }
  for (const T of cats.length ? teams : []) {
    const zs = cats.map(c => T.z[c.key]);
    const low = cats.reduce((a, c) => (T.z[c.key] < T.z[a.key] ? c : a));
    T.punt = { cat: low.label, z: T.z[low.key] };
    const mz = sum(zs) / zs.length;
    T.spread = Math.sqrt(sum(zs.map(z => (z - mz) ** 2)) / zs.length);
  }

  // the per-player awards: each team's list of contributors, its total and its top name
  const tally = (byTeam, key, amount) => {
    if (!byTeam) return;
    for (const T of teams) {
      const ps = byTeam[T.id] || [];
      T[key] = sum(ps.map(amount));
      T[key + 'N'] = ps.length;
      T[key + 'Top'] = ps.length ? ps.reduce((a, b) => (amount(b) > amount(a) ? b : a)) : null;
      T[key + 'List'] = ps;
    }
  };
  const d = draftData();
  tally(d && d.graded ? draftImpact(L, G, d.picks) : null, 'draft', p => p.v);
  tally(pickupImpact(L, G), 'waiver', p => p.v);
  tally(startersMissed(L, G), 'missed', p => p.games);
  tally(benchValue(L, G), 'bench', p => p.v);
  const fans = startsByNbaTeam(L, G) || {};
  for (const T of teams) { const F = fans[T.id]; T.fan = F && F.teams.length ? F : null; T.fanShare = T.fan ? T.fan.teams[0].share : null; }
  const steals = draftSteals();
  for (const T of teams) {
    const ps = (steals && steals[T.id]) || [];
    T.picksList = ps;
    T.steal = ps.length ? ps.reduce((a, b) => (b.gain > a.gain ? b : a)) : null;
    T.bust = ps.length ? ps.reduce((a, b) => (b.gain < a.gain ? b : a)) : null;
    T.stealGain = T.steal ? T.steal.gain : null;
    T.bustGain = T.bust ? T.bust.gain : null;
  }
  const olds = startersAge(L) || {};
  for (const T of teams) { const O = olds[T.id]; T.age = O ? O.age : null; T.oldest = O ? O.oldest : null; T.ageList = O ? O.players : []; }

  const ranked = (key, dir, fmtFn, note) => teams.filter(T => T[key] != null).sort((a, b) => (b[key] - a[key]) * dir).map(T => ({ T, txt: fmtFn(T), note: note ? note(T) : '' }));
  const pickupNote = T => {
    const b = T.waiverTop;
    if (!b) return 'no pickups';
    return `${T.waiverN} pickup${T.waiverN === 1 ? '' : 's'}, best: ${b.name} (${fmtAmount(b.v)} in ${b.weeks} wk${b.weeks === 1 ? '' : 's'})`;
  };
  return [
    { title: 'Best draft', info: 'awDraft', detail: draftDetail, face: T => T.draftTop, list: ranked('draft', 1, T => fmtAmount(T.draft), T => (T.draftTop ? `best: ${T.draftTop.name} (${fmtAmount(T.draftTop.v)} over ${T.draftTop.games} games)` : '')) },
    ...(steals ? [
      { title: 'Steal of the Draft', info: 'awSteal', detail: stealDetail, face: T => T.steal, list: ranked('stealGain', 1, T => signed(T.stealGain, 0), T => `${T.steal.name}: pick ${T.steal.pick}, ranked ${ordinal(T.steal.rank)}`) },
      { title: 'Bust of the Draft', info: 'awBust', detail: bustDetail, face: T => T.bust, list: ranked('bustGain', -1, T => signed(T.bustGain, 0), T => `${T.bust.name}: pick ${T.bust.pick}, ranked ${ordinal(T.bust.rank)}`) }] : []),
    { title: 'Best manager', info: 'awManager', detail: managerDetail, list: ranked('luck', 1, T => `${signed(T.luck, 1)} ${each ? 'cats' : 'wins'}`, T => `${T.record}, all-play ${Math.round(T.allPct * 100)}% (${fmt(T.expW, 1)} expected)`) },
    { title: 'Week of the Year', info: 'awWeek', detail: weekDetail, list: ranked('weekBeat', 1, T => `week ${T.bestWeek.n}: beat ${fmt(T.bestWeek.beat, T.bestWeek.beat % 1 ? 1 : 0)} of ${T.bestWeek.of}`, T => (isPoints() ? `${signed(T.bestWeek.edge, 1)} FP a matchup on average` : `${signed(T.bestWeek.edge, 1)} categories a matchup on average`)) },
    { title: 'Heartbreak Hotel', info: 'awHeart', detail: heartDetail, list: ranked('heartN', 1, T => `${T.heartN} close loss${T.heartN === 1 ? '' : 'es'}`, T => (T.heartN ? `weeks ${T.heart.map(x => x.n).join(', ')}` : '')) },
    { title: 'Waiver Wire Wizard', info: 'awWaiver', detail: waiverDetail, face: T => T.waiverTop, list: ranked('waiver', 1, T => fmtAmount(T.waiver), pickupNote) },
    { title: 'Benchwarmer Blues', info: 'awBench', detail: benchDetail, face: T => T.benchTop, list: ranked('bench', 1, T => fmtAmount(T.bench), T => (T.benchTop ? `most: ${T.benchTop.name} (${fmtAmount(T.benchTop.v)} in ${T.benchTop.games} games)` : '')) },
    { title: 'Street Clothes', info: 'awStreet', detail: streetDetail, face: T => T.missedTop, list: ranked('missed', 1, T => (isOneGame() ? `${T.missed} empty start${T.missed === 1 ? '' : 's'}` : `${T.missed} game${T.missed === 1 ? '' : 's'}`), T => (T.missedTop ? `most: ${T.missedTop.name} (${T.missedTop.games})` : '')) },
    ...(cats.length ? [{ title: 'Biggest punt', info: 'awPunt', list: ranked('punt', 1, T => T.punt.cat, T => `${fmt(-T.punt.z, 1)} spreads below average`).sort((a, b) => a.T.punt.z - b.T.punt.z) },
      { title: 'Even Steven', info: 'awSteven', list: ranked('spread', -1, T => `${fmt(T.spread, 2)} spread`, T => { const order = [...cats].sort((a, b) => T.z[b.key] - T.z[a.key]); return `best: ${order[0].label} · worst: ${order[order.length - 1].label}`; }) }] : []),
    { title: 'Fan Boy', info: 'awFan', detail: fanDetail, logo: T => T.fan.teams[0].team, list: ranked('fanShare', 1, T => `${Math.round(T.fanShare * 100)}% ${T.fan.teams[0].team}`, T => `${T.fan.teams[0].n} of ${T.fan.n} starts`) },
    { title: 'Old', info: 'awUnc', detail: uncDetail, face: T => T.oldest, list: ranked('age', 1, T => `${fmt(T.age, 1)} yrs`, T => (T.oldest ? `oldest regular: ${T.oldest.name} (${Math.floor(T.oldest.age)}, ${T.oldest.weeks} wks)` : '')) },
  ].filter(a => a.list.length);
}

// Sharing them (shareWith, share.js): the awards on screen as drawn last (viewAwards), each award's winner a card in
// the picture (shareCanvas) with the player behind it (Fan Boy: his real team's logo); the text and a link that opens the
// tab (&awards=1 tells the link's preview card what it is, hosting/preview.js: the part after # never reaches a server)
let awardsShown = null;
function awardsShare(S) {
  const { L, awards, done, season, year } = S;
  const title = `${year ? `${year} ` : ''}Season awards`;
  const items = awards.map(a => {
    const win = a.list[0], who = a.face ? a.face(win.T) : null, logo = a.logo ? a.logo(win.T) : null;
    return { label: a.title, html: `<b>${esc(win.T.name)}</b> ${esc(win.txt)}`, aside: win.note ? esc(win.note) : '', text: `${win.T.name} (${win.txt}${win.note ? `; ${win.note}` : ''})`,
      faces: who && who.nba != null ? [{ nbaId: who.nba, name: who.name }] : [], logos: logo ? [logo] : [] };
  });
  const slug = L.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'league';
  const through = !season && done ? `Through week ${done}` : '';
  return {
    title, name: `${L.name} · ${title}`, what: 'Awards', link: 'All the awards', alt: `${title} for ${L.name}`,
    text: [`${L.name} · ${title}${through ? ` (${through.toLowerCase()})` : ''}`, ...items.map(x => `${x.label}: ${x.text}`)].join('\n\n'),
    url: `${location.origin}${location.pathname}?league=${encodeURIComponent(L.id)}&awards=1#awards${season ? `/${encodeURIComponent(season)}` : ''}`,
    file: `${slug}-${year ? `${year}-` : ''}awards.png`,
    draw: () => shareCanvas({ kicker: title.toUpperCase(), title: L.name, date: through, items }),
  };
}

// The season underway: the same awards, from this season's weekly lineups and box scores so far (loadCurSeason, history.js)
function viewAwardsSoFar() {
  const L = fxLeague();
  if (!L || !NBA) return '';
  if (!hasLineupHistory(L)) return `<div class="card"><div class="empty"><strong>No awards for ${esc(sourceName(L))} leagues yet</strong>Awards come from every day's lineups, which the site reads from Fantrax and Sleeper only for now.</div></div>`;
  const C = curAwards[L.id];
  if (!C || C.loading) {
    if (!C || !C.tabWaits) { // (once: a team's card may have started the load)
      loadCurSeason(L).finally(() => { if (ui.tab === 'awards' && !ui.season) render(); });
      curAwards[L.id].tabWaits = true;
    }
    return loadingCard('Loading this season’s lineups and games…');
  }
  // run the awards on a copy of the league that carries this season's weeks
  const L2 = curSeasonLeague(L);
  if (!L2) return '<div class="card"><div class="empty"><strong>No awards yet</strong>They start once the season’s first week of lineups and games is in.</div></div>';
  const done = C.weeks.filter(periodOver).length;
  return viewingLeague(L2, state.fxTeam, () => {
    const known = slpEstimated(L) ? C.weeks.filter(w => periodOver(w) && slpWeekPts(L2, w.n)).length : done;
    const slp = known < done ? ` Best manager, Week of the Year and Heartbreak Hotel count ${known ? `the ${known} week${known === 1 ? '' : 's'} whose Sleeper scores the site has seen` : 'only weeks whose Sleeper scores the site has seen: none yet'} ${infoBtn('slpScores')}` : '';
    return viewAwards(`So far: ${done} finished week${done === 1 ? '' : 's'}${done < 3 ? ', so these will move a lot' : ''} (the week underway counts toward everything but Best manager).${slp}`, done);
  });
}

// sub: the line over the awards (this season's: how many weeks are in), done: this season's finished weeks
function viewAwards(sub = '', done = 0) {
  if (seasonCtx && !seasonCtx.basis) {
    return `<div class="card"><div class="empty"><strong>No awards for this season</strong>No ${SPORT.name} stats are saved for this season (the site has 2016-17 on), and every award needs that season's numbers.</div></div>`;
  }
  // the season's game log (about 350 KB) loads the first time Awards opens
  const L = fxLeague();
  if (L.weeks && L.season && !(L.season in gameLogs)) {
    loadGameLog(L.season).then(() => { if (ui.tab === 'awards') render(); });
    return LOADING_GAMES;
  }
  const me = myTeamId();
  const awards = seasonAwards();
  awardDetails.clear();
  awardsShown = awards ? { L: { id: L.id, name: L.name }, awards, done, season: ui.season, year: seasonCtx ? seasonCtx.label : '' } : null;
  if (!awards) return `<div class="card"><div class="empty"><strong>No awards for this season</strong>Awards need Fantrax's weekly lineups and that season's ${SPORT.name} game logs (the site has 2016-17 on).</div></div>`;
  // awards with a breakdown: each team's name opens what made its number (written now, in this season's context)
  const name = (a, x, place) => {
    if (!a.detail) return esc(x.T.name);
    const key = `${a.title}|${x.T.id}`;
    awardDetails.set(key, { title: `${a.title}: ${place}. ${x.T.name}`, html: a.detail(x.T, x.txt) });
    return `<button type="button" class="link-btn aw-team" data-action="award-team" data-key="${esc(key)}">${esc(x.T.name)}</button>`;
  };
  return `<div class="page-sub-row aw-head">${sub ? `<p class="page-sub">${sub}</p>` : ''}${shareBtn('awards-share')}</div>
  <div class="awards">${awards.map(a => {
    const [win, ...rest] = a.list;
    return `<div class="card award">
      <div class="aw-title">${a.title} ${infoBtn(a.info)}</div>
      <div class="aw-win${win.T.id === me ? ' me' : ''}"><span class="aw-name">${name(a, win, 1)}${win.T.id === me ? ' <span class="badge accent">you</span>' : ''}</span><span class="aw-val">${esc(win.txt)}</span></div>
      ${win.note ? `<div class="small muted">${esc(win.note)}</div>` : ''}
      <ol class="aw-list" start="2">${rest.map((x, i) => `<li class="${x.T.id === me ? 'me' : ''}" title="${esc(x.note)}"><span>${name(a, x, i + 2)}</span><span class="muted">${esc(x.txt)}</span></li>`).join('')}</ol>
    </div>`;
  }).join('')}</div>`;
}
