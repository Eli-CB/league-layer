// League Layer: the Trends tab: who's playing above or below his usual line, and each list's card.
// js/*.js are ES modules, loaded by index.html; each imports what it uses (the order no longer matters).
'use strict';

import { infoBtn } from './info.js?v=__BUILD__';
import { DERIVED, SPORT, STAT_LABEL, isFootball, isGoalie, isHockey } from './sports.js?v=__BUILD__';
import { $, esc, fmt, fmtPct, fmtValue, headshot, isPoints, keep, lastName, nickOf, playerBtn, posTags, scoreCats, segBtns, shortName, signed, sum, teamBtn, ui } from './core.js?v=__BUILD__';
import { NBA, fmtDay, fmtMonthDay, nbaById } from './nba.js?v=__BUILD__';
import { fxLeague, fxTeamName } from './fantrax.js?v=__BUILD__';
import { seasonOf } from './history.js?v=__BUILD__';
import { BOX, boxWait } from './boxscores.js?v=__BUILD__';
import { sortRows, sortTh } from './views.js?v=__BUILD__';
import { lineFp, lineStat, lineValue, ownerTag, rosterOwners, setCardOpen, setSportCardOpen } from './players.js?v=__BUILD__';
import { fitText, shareBtn, sharePad } from './share.js?v=__BUILD__';
// ----- Trends: who's playing above or below his usual line -----
// On a tab of their own (viewTrends; under the Recap until Nov 2026, the owner's ask). Each player's last TREND_GAMES games
// through the latest day of saved box scores, against his average game before
// them (at least TREND_BEFORE of those; the average, not the median, Dec 2026: blocks, steals and threes
// come in whole numbers, and a big man with no block in most games had a usual of 0). One list per counting category the league has (fantasy points in a points
// league), its shooting percentages with real volume, then minutes and shot attempts, the role changes that come first.
// A list ranks by the change per game, not the percentage (1 to 2.6 threes is +160% but a small change); the
// percentage is shown. A fewer-is-better category (turnovers) trends the other way: Heating up is fewer of them (good: the
// change counted his team's way). Owners are today's rosters: who has him now. Football: a week is one game, too few to trend.
const TREND_GAMES = 5, TREND_BEFORE = 5, TREND_TOP = 5, TREND_WAIVERS = 5;
const TREND_NAMES = { to: 'Turnovers', pts: 'Points', reb: 'Rebounds', ast: 'Assists', stl: 'Steals', blk: 'Blocks', tpm: 'Threes', oreb: 'Offensive rebounds',
  dreb: 'Defensive rebounds', g: 'Goals', a: 'Assists', sog: 'Shots on goal', hit: 'Hits', pim: 'Penalty minutes', ppp: 'Power-play points',
  ppg: 'Power-play goals', ppa: 'Power-play assists', pm: 'Plus/minus', fow: 'Faceoffs won', shp: 'Short-handed points' };
const median = xs => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const mean = xs => (xs.length ? sum(xs) / xs.length : 0);
const trendMinutes = () => SPORT.minutes.regular; // a regular's minutes (hockey: ice time) a game

// The lists: [{ key, label, get(line), neg }] (neg: fewer is better; pct: a shooting category, with the attempts it needs a game; role: minutes, shots)
function trendStats() {
  const cols = new Set(BOX.cols || []), has = k => cols.has(k) || !!DERIVED[k];
  const out = [];
  if (isPoints()) out.push({ key: 'fp', label: 'Fantasy points', get: s => lineFp(s) });
  else for (const c of scoreCats()) {
    if (c.fp || ['dd', 'td', 'gp1'].includes(c.key)) continue; // (a double-double is yes or no)
    if (c.pct && !c.rate) { if (!isHockey() && has(c.made) && has(c.att)) out.push({ key: c.key, label: c.label, pct: c, minAtt: c.att === 'fta' ? 3 : 8 }); continue; }
    if (c.rate || !has(c.key)) continue;
    out.push({ key: c.key, label: TREND_NAMES[c.key] || c.label, get: s => lineStat(s, c.key), neg: !!c.neg });
  }
  // (minutes first, then the categories in the league's order, shooting in its place, and shot attempts)
  if (has('min')) out.unshift({ key: 'min', label: SPORT.minutes.label, get: s => s.min || 0, role: true });
  if (has('fga') && !isHockey()) out.push({ key: 'fga', label: 'Shot attempts', get: s => s.fga || 0, role: true });
  return out;
}

// Every player with enough games: his recent games and the ones before, each stat's now and before (and how far it moved)
function trendPlayers(end) {
  const stats = trendStats(), keys = BOX.cols || [], out = [];
  for (const [id, games] of BOX.byPlayer) {
    const raw = nbaById.get(id);
    if (!raw || isGoalie(raw)) continue;
    const played = games.filter(g => g[0] <= end && (g[1].min || 0) > 0).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    if (played.length < TREND_GAMES + TREND_BEFORE) continue;
    const recent = played.slice(-TREND_GAMES), before = played.slice(0, -TREND_GAMES);
    if (Date.parse(end) - Date.parse(recent[recent.length - 1][0]) > 7 * 864e5) continue; // hasn't played lately: not a trend
    const R = recent.map(g => g[1]), B = before.map(g => g[1]);
    const row = { raw, id, recent, played, minNow: mean(R.map(s => s.min || 0)), minBefore: mean(B.map(s => s.min || 0)), stats: {} };
    for (const st of stats) {
      if (st.pct) {
        const att = xs => sum(xs.map(s => lineStat(s, st.pct.att))), made = xs => sum(xs.map(s => lineStat(s, st.pct.made)));
        const aN = att(R), aB = att(B);
        if (aN / R.length < st.minAtt || aB / B.length < st.minAtt / 2) continue;
        const now = made(R) / aN, was = made(B) / aB;
        // the makes a game above (or below) his usual rate; his attempts a game now and before (the card's)
        const move = (now - was) * aN / R.length;
        row.stats[st.key] = { now, was, move, good: move, attNow: aN / R.length, attWas: mean(B.map(s => lineStat(s, st.pct.att))) };
      } else {
        const now = mean(R.map(st.get)), was = mean(B.map(st.get));
        row.stats[st.key] = { now, was, move: now - was, good: st.neg ? was - now : now - was }; // (good: the change his team wants)
      }
    }
    // his whole line now and before, for what it's worth (the waiver list)
    const line = xs => Object.fromEntries(keys.map(k => [k, mean(xs.map(s => s[k] || 0))]));
    row.valueNow = lineValue(line(R));
    row.valueWas = lineValue(Object.fromEntries(keys.map(k => [k, mean(B.map(s => s[k] || 0))])));
    row.gain = row.valueNow - row.valueWas;
    out.push(row);
  }
  return { stats, players: out };
}

// A regular teammate (SPORT.minutes.core+ a game; hockey: a skater) who missed most of these games: "with Edwards out"
function teammateOut(row, regulars) {
  const team = row.recent[row.recent.length - 1][3], dates = row.recent.filter(g => g[3] === team).map(g => g[0]);
  if (dates.length < 3) return '';
  const gone = (regulars.get(team) || []).filter(m => m.id !== row.id && dates.filter(d => !m.days.has(d)).length >= Math.ceil(dates.length * 0.6));
  if (!gone.length) return '';
  const m = gone.sort((a, b) => b.min - a.min)[0];
  return `with ${esc(nickOf(m.id, m.name) || lastName(m.name, true))} out`;
}
function teamRegulars(end) {
  const out = new Map();
  for (const [id, games] of BOX.byPlayer) {
    const g = games.filter(x => x[0] <= end && (x[1].min || 0) > 0);
    if (g.length < TREND_BEFORE) continue;
    const min = median(g.map(x => x[1].min || 0));
    if (min < SPORT.minutes.core) continue;
    const team = g.reduce((a, b) => (a[0] > b[0] ? a : b))[3], raw = nbaById.get(id);
    if (!raw || isGoalie(raw)) continue; // (a backup goalie sits most games: never "out")
    if (!out.has(team)) out.set(team, []);
    out.get(team).push({ id, name: raw.name, min, days: new Set(games.map(x => x[0])) }); // (a game anywhere: traded isn't "out")
  }
  return out;
}

// What the tab and a list's card share, through a day (end): every player's trend, who has him (a league's teams today,
// or the sandbox's My team: L null), which players a list takes, and why they moved
function trendKit(L, end) {
  const up = ui.trendDir !== 'down';
  const { stats, players } = trendPlayers(end);
  const { owner } = rosterOwners(L), regulars = up ? teamRegulars(end) : null;
  const whose = raw => ownerTag(owner, raw.id);
  const regular = row => (up ? row.minNow >= trendMinutes() : row.minBefore >= trendMinutes()); // a regular, now (or before a drop)
  // a category's list: moved this way, and by enough (a small wobble isn't a trend); the value lists: moved this way
  const takes = (st, row) => {
    if (st.value) return (up ? row.gain > 0 : row.gain < 0) && regular(row);
    const x = row.stats[st.key];
    if (!x || !(up ? x.good > 0 : x.good < 0) || !regular(row)) return false;
    return st.pct || x.was <= 0 || Math.abs(x.move) / x.was >= 0.15;
  };
  // why, where the box scores can say: a regular teammate out (heating up), then his minutes moving (a category's
  // list), or the n stats that moved most his way (by value), listed in the stats' own order
  const minutesNote = row => (Math.abs(row.minNow - row.minBefore) >= 4 ? `${SPORT.minutes.label.toLowerCase()} ${Math.round(row.minBefore)} → ${Math.round(row.minNow)}` : '');
  const moved = (row, n) => {
    const most = new Set(stats.filter(st => !st.pct && !st.role && row.stats[st.key] && (up ? row.stats[st.key].good > 0 : row.stats[st.key].good < 0) && row.stats[st.key].was > 0)
      .sort((a, b) => Math.abs(row.stats[b.key].move / row.stats[b.key].was) - Math.abs(row.stats[a.key].move / row.stats[a.key].was)).slice(0, n));
    return stats.filter(st => most.has(st)).map(st => `${esc(STAT_LABEL[st.key] || st.label)} ${fmt(row.stats[st.key].now, 1)} vs ${fmt(row.stats[st.key].was, 1)}`);
  };
  const why = (row, st, n = 2) => [up ? teammateOut(row, regulars) : '', ...(st.value ? moved(row, n) : [st.role ? '' : minutesNote(row)])].filter(Boolean).join(' · ');
  // whose players: a league's teams (Rostered) or the ones it can still have (Waivers); the sandbox's My team or everyone else
  const groups = {
    all: () => true, rostered: row => owner.has(row.id), mine: row => owner.has(row.id), others: row => !owner.has(row.id),
    waivers: row => !owner.has(row.id) && !!row.raw.fx && row.raw.fx.st !== 'T',
  };
  return { up, stats, players, owner, whose, takes, why, groups };
}
// The value lists' stat: what a game of his is worth (categories won, or fantasy points)
const trendValueStat = () => ({ key: 'value', label: isPoints() ? 'Fantasy points' : 'Value', value: true });
// A list's heading: the button that opens its card (trend-cat; a value list also says whose players it's of)
const trendOpen = (key, label, whose = '') => `<button type="button" class="tr-open" data-action="trend-cat" data-key="${key}"${whose ? ` data-whose="${whose}"` : ''} title="Every player in this list, game by game">${esc(label)}<span class="tr-chev" aria-hidden="true">›</span></button>`;

// Each list's top players, as the tab shows them and the share draws them: cats [{ st, top }] in the stats' order; values
// [{ st, title, whose, top }]: a league's Rostered and Waivers, the sandbox's My team and Everyone else (All players
// while My team is empty)
function trendTops(L, end) {
  const K = trendKit(L, end), { up, stats, players } = K, G = K.groups, VS = trendValueStat();
  const cats = stats.map(st => ({ st, top: players.filter(row => K.takes(st, row)).sort((a, b) => (up ? b.stats[st.key].good - a.stats[st.key].good : a.stats[st.key].good - b.stats[st.key].good)).slice(0, TREND_TOP) }))
    .filter(c => c.top.length);
  // By what a player's games are worth (categories won, or fantasy points, a game): the rostered players who moved most
  // either way, and the same for the ones a league can still have (no fantasy team)
  const byValue = (list, n) => list.filter(row => K.takes(VS, row)).sort((a, b) => (up ? b.gain - a.gain : a.gain - b.gain)).slice(0, n);
  const values = [['Rostered', 'rostered', L ? byValue(players.filter(G.rostered), TREND_TOP) : []], ['Waivers', 'waivers', L ? byValue(players.filter(G.waivers), TREND_WAIVERS) : []],
    ['My team', 'mine', L ? [] : byValue(players.filter(G.mine), TREND_TOP)], // (the sandbox: My team's, then everyone else's; one list while My team is empty)
    [K.owner.size ? 'Everyone else' : 'All players', K.owner.size ? 'others' : 'all', L ? [] : byValue(players.filter(G.others), TREND_TOP)]]
    .map(([title, whose, top]) => ({ st: VS, title, whose, top })).filter(v => v.top.length);
  return { K, up, cats, values };
}

// A list's number (a percentage, or one decimal) and its change: "+35%", a shooting list's "+1.2 makes"; a value list's
// (trendValueNums) its value a game and the change in it, its "+" kept (the owner's ask, Nov 23, 2026: VAL has none elsewhere)
const trendFmt = st => (st.pct ? v => fmtPct(v) : v => fmt(v, 1));
const trendChange = (st, x) => (st.pct ? `${x.move > 0 ? '+' : '−'}${fmt(Math.abs(x.move), 1)} makes`
  : x.was > 0 ? `${x.move > 0 ? '+' : '−'}${Math.round(Math.abs(x.move) / x.was * 100)}%` : `${x.move > 0 ? '+' : '−'}${fmt(Math.abs(x.move), 1)}`);
const trendValueNums = row => [fmtValue(row.valueNow), isPoints() ? fmtValue(row.gain) : signed(row.gain, 2)];

// Through a day (end), for a league's teams, or everyone in the sandbox (L null: My team, then everyone else)
function trendsCard(L, end) {
  if (!BOX || isFootball()) return '';
  const T = trendTops(L, end), { K, up } = T;
  const fmtOf = trendFmt, change = trendChange;
  // (mine: a list of only My team's players, which needn't say so on each)
  const rowHtml = (row, i, num, note, mine) => `<li class="tr-row"><span class="tr-rank">${i + 1}</span>${headshot({ nbaId: row.id, name: row.raw.name }, 28)}
      <div class="tr-main"><div class="tr-name">${playerBtn(row.id, row.raw.name)} <span class="muted small">${teamBtn(row.raw.team)}</span></div>
      <div class="tr-meta">${[!mine && K.whose(row.raw), note].filter(Boolean).join(' · ')}</div></div>${num}</li>`;

  const lists = T.cats.map(({ st, top }) => {
    const fm = fmtOf(st);
    const rows = top.map((row, i) => {
      const x = row.stats[st.key];
      const num = `<div class="tr-num"><b>${fm(x.now)}</b> <span class="muted">vs ${fm(x.was)}</span><div class="small ${up ? 'pos-good' : 'pos-bad'}">${change(st, x)}</div></div>`;
      return rowHtml(row, i, num, K.why(row, st));
    }).join('');
    return `<section class="tr-cat"><h3 class="sub">${trendOpen(st.key, st.label)}</h3><ol class="tr-list">${rows}</ol></section>`;
  });

  // The value lists (trendTops). Value is the column's label, said once.
  const VAL = isPoints() ? 'FP' : 'VAL', VS = trendValueStat();
  const valueRows = (list, mine) => list.map((row, i) => {
    // his value a game now, and the change under it (from his usual game: the (i) and the hover say so); the change keeps
    // its "+" here, as every Trends list's does (the owner's ask, Nov 23, 2026: VAL has none elsewhere)
    const num = `<div class="tr-num" title="${esc(`${VAL} a game: ${fmtValue(row.valueNow)} in his last ${TREND_GAMES}, ${fmtValue(row.valueWas)} usually`)}"><b>${trendValueNums(row)[0]}</b><div class="small ${up ? 'pos-good' : 'pos-bad'}">${trendValueNums(row)[1]}</div></div>`;
    return rowHtml(row, i, num, K.why(row, VS), mine);
  }).join('');
  const valueLists = T.values.map(({ title, whose, top }) => `<section class="tr-cat"><h3 class="sub tr-head">${trendOpen('value', title, whose)}<span class="tr-col">${VAL}</span></h3><ol class="tr-list">${valueRows(top, whose === 'mine')}</ol></section>`);

  const seg = segBtns('Trending', 'trend-dir', 'dir', [['up', 'Heating up'], ['down', 'Cooling off']], up ? 'up' : 'down');
  const body = lists.length || valueLists.length
    ? `${valueLists.length ? `<div class="tr-grid tr-value">${valueLists.join('')}</div>` : ''}
       <div class="tr-grid">${lists.join('')}</div>`
    : `<p class="muted small" style="margin:0">Not enough games yet: a trend compares a player's last ${TREND_GAMES} games with at least ${TREND_BEFORE} before them.</p>`;
  return `<div class="card trends">
    <div class="card-head"><h2>Trends ${infoBtn('trends')}</h2><span class="tr-head-end">${seg}${lists.length || valueLists.length ? shareBtn('trends-share') : ''}</span></div>
    ${body}
  </div>`;
}

// ----- A list's card: everyone trending that way, game by game -----
// A list's heading on the Trends tab opens it ('trend-cat'), in the player card's popup: every player the list takes,
// not just its top 5, TREND_CARD at a time. Each one's last TREND_GAMES games one by one (above his usual game green,
// below red), their average, his usual (his average game before them), his season, his minutes, and the change, by which
// they're ranked; a column's heading sorts by it instead (ui.trendSort). The direction and whose players (All, a
// league's Rostered or Waivers, the sandbox's My team or Everyone else) are picked in the card (ui.trendCard).
const TREND_CARD = 25;
const trendEnd = () => (BOX ? [...BOX.finals].map(k => k.slice(0, 10)).sort().pop() || null : null);
const trendSortStart = () => ({ key: 'move', dir: ui.trendDir === 'down' ? 1 : -1 }); // (the way it's going first)

function trendCardHtml() {
  const C = ui.trendCard, end = trendEnd();
  if (!C || !end || isFootball()) return null;
  const L = fxLeague(), K = trendKit(L, end), { up } = K;
  const st = C.key === 'value' ? trendValueStat() : K.stats.find(s => s.key === C.key);
  if (!st) return null;
  const choices = L ? [['all', 'All'], ['rostered', 'Rostered'], ['waivers', 'Waivers']]
    : K.owner.size ? [['all', 'All'], ['mine', 'My team'], ['others', 'Everyone else']] : [['all', 'All']];
  const whose = choices.some(c => c[0] === C.whose) ? C.whose : 'all';
  // a game's number for this list (a shooting percentage: its makes and attempts), and his season's
  const get = st.value ? s => lineValue(s) : st.get;
  const seasonOf = row => {
    const G = row.played.map(g => g[1]);
    if (st.value) return lineValue(Object.fromEntries((BOX.cols || []).map(k => [k, mean(G.map(s => s[k] || 0))])));
    if (st.pct) { const a = sum(G.map(s => lineStat(s, st.pct.att))); return a ? sum(G.map(s => lineStat(s, st.pct.made))) / a : 0; }
    return mean(G.map(get));
  };
  const list = K.players.filter(row => K.groups[whose](row) && K.takes(st, row))
    .map(row => ({ row, x: st.value ? { now: row.valueNow, was: row.valueWas, move: row.gain, good: row.gain } : row.stats[st.key], season: seasonOf(row) }));
  // ranked by the change, the way it's going (the tab's order: the number by each name), then by the column picked
  const ranked = list.sort((a, b) => (up ? b.x.good - a.x.good : a.x.good - b.x.good));
  const rank = new Map(ranked.map((r, i) => [r, i + 1]));
  const so = ui.trendSort;
  const sortVal = r => (so.key === 'season' ? r.season : so.key === 'min' ? r.row.minNow : so.key === 'pct' ? (r.x.was > 0 ? r.x.move / r.x.was : null) : so.key === 'move' ? r.x.good : r.x[so.key] ?? null); // (Change: the way his team wants first)
  const rows = sortRows(ranked, sortVal, so.dir); // (ties in rank order)

  const fm = st.value ? v => fmtValue(v) : st.pct ? v => fmtPct(v) : v => fmt(v, 1);
  const one = v => (st.value ? fmtValue(v) : st.key === 'min' ? String(Math.round(v)) : Number.isInteger(v) ? String(v) : fmt(v, 1));
  // one of his last games: its number, green above his usual game and red below (turnovers: green below); its date, opponent and minutes on hover
  const gameCell = (x, g) => {
    const s = g[1], sc = BOX.scores && BOX.scores.get(`${g[0]} ${g[3]}`);
    let txt, v;
    if (st.pct) { const m = lineStat(s, st.pct.made), a = lineStat(s, st.pct.att); txt = `${m}/${a}`; v = a ? m / a : null; } else { v = get(s); txt = one(v); }
    const cls = v == null || Math.abs(v - x.was) < 1e-9 ? '' : (v > x.was) !== !!st.neg ? ' hi' : ' lo';
    const tip = [fmtDay(g[0]), sc ? (sc.home === g[3] ? `vs ${sc.away}` : `@ ${sc.home}`) : '', `${Math.round(s.min || 0)} ${SPORT.minutes.words}`].filter(Boolean).join(' · ');
    return `<td class="sc tr-g" title="${esc(tip)}"><span class="tr-gv${cls}">${txt}</span></td>`;
  };
  const MIN = SPORT.minutes.short, ATT = st.pct ? STAT_LABEL[st.pct.att] || 'Att' : '';
  const arrow = (a, b, d) => `${fmt(a, d)}<span class="muted">→</span>${fmt(b, d)}`;
  const tr = r => {
    const { row, x } = r, raw = row.raw, notes = K.why(row, st, 3);
    const move = st.value && !isPoints() ? signed(x.move, 2) : signed(x.move, 1); // (with its "+", as the tab's)
    const sub = st.pct ? 'makes' : !st.value && x.was > 0 ? `${x.move > 0 ? '+' : '−'}${Math.round(Math.abs(x.move) / x.was * 100)}%` : '';
    return `<tr><td class="pf-name"><div class="bplayer"><span class="perf-rank">${rank.get(r)}</span>${headshot({ nbaId: row.id, name: raw.name }, 34)}<div class="bmain">
        <div class="bname">${playerBtn(row.id, raw.name)}</div>
        <div class="pmeta">${[raw.team && teamBtn(raw.team), (raw.pos || []).length && posTags(raw.pos), whose !== 'mine' && K.whose(raw)].filter(Boolean).join(' · ')}</div>
        ${notes ? `<div class="pmeta tr-why">${notes}</div>` : ''}</div></div></td>
      ${row.recent.map(g => gameCell(x, g)).join('')}
      <td class="sc"><b>${fm(x.now)}</b></td><td class="sc">${fm(x.was)}</td><td class="sc">${fm(r.season)}</td>
      ${st.pct ? `<td class="sc">${arrow(x.attWas, x.attNow, 1)}</td>` : ''}${st.key === 'min' ? '' : `<td class="sc">${arrow(row.minBefore, row.minNow, 0)}</td>`}
      <td class="num pf-v"><span class="${x.good > 0 ? 'pos-good' : x.good < 0 ? 'pos-bad' : ''}">${move}</span>${sub ? `<div class="tr-sub">${sub}</div>` : ''}</td></tr>`;
  };
  const th = (key, label, tip, cls = 'sc') => sortTh('trend-sort', key, label, so, { cls, tip, down: so.dir < 0 });
  const head = `<tr><th class="pf-name">Player</th><th class="sc" colspan="${TREND_GAMES}" title="His last ${TREND_GAMES} games, oldest first: ${st.neg ? 'green below his usual game (fewer is better), red above' : 'green above his usual game, red below'}">Last ${TREND_GAMES} games</th>
    ${th('now', 'Avg', `Those ${TREND_GAMES} games' average`)}${th('was', 'Usual', 'His average game before those')}${th('season', 'Season', 'Every game he has played this season')}
    ${st.pct ? th('attNow', ATT, `${ATT} a game: usual → last ${TREND_GAMES}`) : ''}${st.key === 'min' ? '' : th('min', MIN, `Minutes a game: usual → last ${TREND_GAMES}`)}${th('move', 'Change', st.pct ? 'Makes a game above (or below) his usual rate' : 'The average less his usual game', 'num pf-v')}</tr>`;

  const bar = `<div class="tr-card-bar">${segBtns('Trending', 'trend-dir', 'dir', [['up', 'Heating up'], ['down', 'Cooling off']], up ? 'up' : 'down', ' data-card="1"')}
    ${choices.length > 1 ? segBtns('Whose players', 'trend-whose', 'whose', choices, whose) : ''}</div>`;
  const shown = rows.slice(0, C.n);
  const html = `${bar}${shown.length ? `<div class="perf-wrap"><table class="perf-table tr-table"><thead>${head}</thead><tbody>${shown.map(tr).join('')}</tbody></table>
    ${rows.length > shown.length ? `<div class="pf-more"><button type="button" class="btn sm" data-action="trend-more">Show ${Math.min(TREND_CARD, rows.length - shown.length)} more</button></div>` : ''}</div>`
    : `<p class="muted small">No one ${up ? 'heating up' : 'cooling off'} here${whose === 'all' ? '' : ` (${choices.find(c => c[0] === whose)[1]})`}.</p>`}`;
  const title = `<span class="dt-name">${esc(st.label)} ${infoBtn('trendCard')}</span><span class="dt-bio">${list.length} ${list.length === 1 ? 'player' : 'players'} · through ${fmtMonthDay(end)}</span>`;
  return { title, html };
}
// Draws the card (keep: where it was scrolled, as a sort or Show more leaves it)
function showTrendCard(keep) {
  const C = trendCardHtml();
  if (!C) return;
  const body = $('#detailBody'), wrap = () => (body.querySelector ? body.querySelector('.perf-wrap') : null);
  const top = body.scrollTop, left = (wrap() || {}).scrollLeft || 0;
  body.innerHTML = C.html;
  $('#detailTitle').innerHTML = C.title;
  setCardOpen(null);
  setSportCardOpen(null);
  const d = $('#detailDialog');
  if (!d.open) d.showModal();
  if (!keep) { body.scrollTop = 0; return; }
  body.scrollTop = top;
  const w = wrap();
  if (w) w.scrollLeft = left;
}

// ----- Share: the tab as a picture and as text (shareWith, share.js) -----
// The direction on screen: each value list's top 5 (a league's Rostered and Waivers, the sandbox's own), then each
// category's top TREND_SHARE (Minutes first, as the tab), every row his number now and the change. A league's picture can
// leave out its names (Team names: Hide, as the Recap's Players view), the sandbox's has none to hide.
const TREND_SHARE = 3;
// a note or a team's name as plain text (the tab's are HTML: teammateOut's names escaped)
const unHtml = h => String(h || '').replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (m, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k]);
// The lists as sections: { title, unit, whose, rows: [{ row, name, team, owner, now, was, change, note }] }
function trendSections(L, end) {
  const T = trendTops(L, end), { K, up } = T;
  // whose he is, but where the list already says it (Waivers: nobody's; My team: yours)
  const ownerOf = (row, whose) => { const tid = K.owner.get(row.id); return whose === 'waivers' || whose === 'mine' || !tid ? '' : fxTeamName(tid); };
  const one = (row, st, whose, now, was, change) => ({ row, name: row.raw.name, team: row.raw.team || '', owner: ownerOf(row, whose), now, was, change, note: unHtml(K.why(row, st, 1)) });
  // (the sandbox's one All players list: its top TREND_SHARE, as tall as the Minutes card beside it, the owner's ask, Dec 2, 2026)
  const values = T.values.map(({ st, title, whose, top }) => ({ title, whose, unit: isPoints() ? 'FP' : 'VAL', rows: top.slice(0, whose === 'all' ? TREND_SHARE : top.length).map(row => { const [now, change] = trendValueNums(row); return one(row, st, whose, now, '', change); }) }));
  const cats = T.cats.map(({ st, top }) => ({ title: st.label, whose: 'all', unit: '', rows: top.slice(0, TREND_SHARE).map(row => {
    const x = row.stats[st.key], fm = trendFmt(st);
    return one(row, st, 'all', fm(x.now), fm(x.was), trendChange(st, x));
  }) }));
  return { up, sections: [...values, ...cats] };
}
const trendDirName = up => (up ? 'Heating up' : 'Cooling off');
function trendsText(L, end, D) {
  const head = `${L ? `${L.name} · ` : ''}Trends: ${trendDirName(D.up)} (last ${TREND_GAMES} games against his usual, through ${fmtMonthDay(end)})`;
  const row = (r, i) => `${i + 1}. ${r.name}${r.owner ? ` (${r.owner})` : ''}: ${r.now}${r.was ? ` vs ${r.was}` : ''}, ${r.change}`;
  return [head, ...D.sections.map(S => [`${S.title}${S.unit ? ` (${S.unit} a game)` : ''}`, ...S.rows.map(row)].join('\n'))].join('\n\n');
}
// The picture: the sections two to a row, each a card of its players (his rank, round photo, name with one initial, his
// NBA team and whose he is or why he moved, his number now and the change, green or red)
async function trendsCanvas(L, end, D, anon) {
  const RH = 84, HEAD = 76, gap = 22, cardH = S => HEAD + S.rows.length * RH + 18;
  const pairs = [];
  for (let i = 0; i < D.sections.length; i += 2) pairs.push(D.sections.slice(i, i + 2));
  const K = await sharePad(700 + sum(pairs.map(p => Math.max(...p.map(cardH)) + gap)));
  const { C, inner, ctx, font, text, round, photo } = K, x0 = C.pad, hw = (inner - gap) / 2;
  await K.prep(D.sections.flatMap(S => S.rows.map(r => ({ nbaId: r.row.id, name: r.name }))), false);
  const card = (S, x, y, h) => {
    round(x, y, hw, h, 28, C.card);
    font(22, 700, 2); text(fitText(ctx, S.title.toUpperCase(), hw - 120), x + 28, y + 30, C.accent);
    if (S.unit) { font(20, 600, 1); text(S.unit, x + hw - 28, y + 32, C.muted, 'right'); }
    S.rows.forEach((r, i) => {
      const ry = y + HEAD + i * RH, numW = 120, tx = x + 108, tw = x + hw - 28 - numW - 12 - tx;
      font(22, 700); text(String(i + 1), x + 36, ry + 18, C.muted, 'center');
      photo({ nbaId: r.row.id, name: r.name }, x + 52, ry + 4, 52);
      // (a long name smaller before it's cut: "V. Wembanyama")
      const nm = shortName(r.name);
      font(26, 700, -0.3); const small = ctx.measureText(nm).width > tw;
      if (small) font(21, 700, -0.3);
      text(fitText(ctx, nm, tw), tx, ry + (small ? 7 : 4), C.text);
      font(19, 500); text(fitText(ctx, [r.team, anon ? '' : r.owner, r.note].filter(Boolean).join(' · '), tw), tx, ry + 38, C.muted);
      font(28, 700); text(r.now, x + hw - 28, ry + 2, C.text, 'right');
      font(20, 700); text(r.change, x + hw - 28, ry + 38, D.up ? C.good : C.bad, 'right');
    });
  };
  let y = K.top({ kicker: `TRENDS · ${trendDirName(D.up).toUpperCase()}`, title: anon || !L ? '' : L.name,
    date: `Last ${TREND_GAMES} compared to usual` });
  for (const p of pairs) {
    const h = Math.max(...p.map(cardH));
    p.forEach((S, i) => card(S, x0 + i * (hw + gap), y, h));
    y += h + gap;
  }
  return K.done(y - gap);
}
// The Share button's (L null: the sandbox's, with the site's address)
function trendsShare(L) {
  const end = trendEnd();
  if (!end || !BOX || isFootball()) return null;
  const D = trendSections(L, end);
  if (!D.sections.length) return null;
  const dir = D.up ? 'up' : 'down', title = `Trends: ${trendDirName(D.up)}`;
  const slug = L ? L.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'league' : SPORT.key;
  const file = `${slug}-trends-${dir}.png`, anonFile = `trends-${dir}.png`;
  return {
    title, name: `${L ? L.name : 'League Layer'} · ${title}`, what: 'Trends', link: L ? 'Trends' : 'Find your own on League Layer',
    text: trendsText(L, end, D), file, anonFile, alt: `${title}${L ? ` in ${L.name}` : ''}, through ${fmtMonthDay(end)}`,
    url: L ? `${location.origin}${location.pathname}?league=${encodeURIComponent(L.id)}&trend=${dir}#trends` : `${location.origin}${location.pathname}`,
    draw: anon => trendsCanvas(L, end, D, anon), canHide: !!L, // (a league's: its name and teams' names left out on Hide)
  };
}

// The Trends tab: every player's last games through the latest day the saved box scores have. In a league, its teams and
// scoring; in the sandbox (state.browse), a standard 9-category league, My team's list by value and everyone else's
function viewTrends() {
  if (!NBA) return '';
  const L = fxLeague(), note = ''; // (the sandbox's sport and scoring are menus in the head: sbMenus)
  if (!BOX) return `${note}${boxWait('trends', 'Trends', "Loading the season's box scores…")}`;
  const end = trendEnd();
  return `${note}${end ? trendsCard(L, end) : `<div class="card"><div class="empty"><strong>No trends yet</strong>They start once the season's first games are in.</div></div>`}`;
}

export {
  TREND_GAMES,
  TREND_BEFORE,
  TREND_TOP,
  TREND_WAIVERS,
  TREND_NAMES,
  median,
  mean,
  trendMinutes,
  trendStats,
  trendPlayers,
  teammateOut,
  teamRegulars,
  trendKit,
  trendValueStat,
  trendOpen,
  trendTops,
  trendFmt,
  trendChange,
  trendValueNums,
  trendsCard,
  TREND_CARD,
  trendEnd,
  trendSortStart,
  trendCardHtml,
  showTrendCard,
  TREND_SHARE,
  unHtml,
  trendSections,
  trendDirName,
  trendsText,
  trendsCanvas,
  trendsShare,
  viewTrends,
};
export function __set() { throw new Error("nothing settable"); }
