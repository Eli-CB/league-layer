// League Layer: Players tab, recommended adds and the player card.
// js/*.js are ES modules, loaded by index.html; each imports what it uses (the order no longer matters).
'use strict';

import { COUNT_KEYS, DERIVED, POSITIONS, SPORT, STAT_LABEL, gamesTag, isFootball, isGoalie, isHockey, notHisCat } from './sports.js?v=__BUILD__';
import { $, BASE, IMG, LOCAL, byId, esc, fmt, fmtFp, fmtPct, fmtTime, fmtValue, fpBase, headshot, injBadge, injWhen, isPoints, isRookie, keep, leaguePoints, lineCats, linkTeams, loadingCard, loadingLine, nameShown, nickOf, pctOf, playerBtn, playerPhoto, posTags, rookieBadge, scoreCats, segBtns, shade, shotFp, shotPoints, shotVol, signed, sortDesc, statOf, statVal, state, sum, teamBtn, teamLink, teamLogo, ui, value } from './core.js?v=__BUILD__';
import { NBA, addDays, basisLabel, catWins, expectedGames, fmtDay, fmtMonthDay, fmtTotal, gameFinal, gamesIn, matchDates, mondayOf, nbaById, nbaPlayers, nbaStats, nextGame, normName, perGame, playerFromRaw, playoffDays, playoffSlate, seasonTotal, seasonTotalTip, startWords, statObj, teamDates, teamInfo, todayIso, totalLabel, weekShifts, weekStartAt } from './nba.js?v=__BUILD__';
import { infoBtn } from './info.js?v=__BUILD__';
import { FX_STATUS, fxLeague, fxOpponentFor, fxPeriodFor, fxTeamName, hasLineupHistory, myTeamId } from './fantrax.js?v=__BUILD__';
import { footballPts, footballWords, projRows } from './football.js?v=__BUILD__';
import { render } from './render.js?v=__BUILD__';
import { loadRosterWeeks, rosterWeeksLoad } from './history.js?v=__BUILD__';
import { BOX, loadBoxes } from './boxscores.js?v=__BUILD__';
import { ordinal, sortRows, sortTh } from './views.js?v=__BUILD__';
import { WEEK_GAMES } from './matchups.js?v=__BUILD__';
import { mean, median } from './trends.js?v=__BUILD__';
import { live, liveDot, liveGame, liveLines, liveOn, liveStatus, startLive } from './live.js?v=__BUILD__';
import { SB_ME, sbAddBtn, sbCardLine, sbState } from './sandbox.js?v=__BUILD__';
// ----- Performances: every NBA stat line from today, the last game day or this week so far, in one sortable table -----
// Today's games come from ESPN as they're played (live.js). Category leagues rank what the games added to winning a
// week's categories against not playing (catWins), so a week adds them up; points leagues use fantasy points.
const lineStat = (line, k) => (DERIVED[k] ? sum(Object.entries(DERIVED[k]).map(([b, c]) => (line[b] || 0) * c)) : line[k] || 0);
// (with any one-game bonuses its games carry: Sleeper's 40-point games and the like, gameBonus)
const lineFp = line => sum(Object.entries(leaguePoints() || {}).map(([k, v]) => lineStat(line, k) * v)) + (line.bonus || 0);
// a game's value: fantasy points, or categories won against not playing (catWins), as player value counts an average game
const lineValue = line => (isPoints() ? lineFp(line) : sum(Object.values(catWins(line))));

// Values add up linearly, so an average line (statLine of per-game stats) is worth the average of its games
const statLine = s => Object.fromEntries(COUNT_KEYS.map(k => [k, s[k] != null ? s[k] : statVal(s, k)])); // season rows have makes, projections FG%

// The days Performances can show: today (when there are games), the latest earlier day with games, and the days of
// this week's matchup that have them. The week is only offered once it holds more than one day.
function perfDays() {
  const today = todayIso();
  const played = new Set([...BOX.finals].map(x => x.slice(0, 10)));
  for (const [d, lines] of live.lines) if (lines.size) played.add(d);
  const day = [...played].filter(x => x < today).sort().pop() || null;
  const games = played.has(today) || [...teamDates.values()].some(ds => ds.has(today)) || live.games.some(g => g.d === today);
  // This period: the matchup's game days so far, once there's more than one (one is just Today or Yesterday). Last period:
  // the whole one before it, all week, so the morning after (and the rest of the week) still shows how it went
  const cur = matchDates(mondayOf(today)), now = cur.filter(x => x <= today && played.has(x));
  const last = matchDates(mondayOf(addDays(cur[0], -1))).filter(x => x < cur[0] && played.has(x));
  const year = [...played].filter(x => x <= today).sort(); // every game day of the season so far
  return { today: games ? today : null, started: played.has(today) || live.games.some(g => g.d === today && g.state !== 'pre'), day, week: now.length > 1 ? now : null, last: last.length ? last : null, year };
}

// Each player's lines over those days (the saved box scores, else ESPN's), added up, with what they added: fantasy
// points, or categories won (catWins), so every game counts. z: each category's share, which its column sorts by.
function perfRows(dates) {
  const byId = new Map();
  const add = (id, d, line) => { if (!byId.has(id)) byId.set(id, []); byId.get(id).push([d, line]); };
  const want = new Set(dates);
  for (const [id, byDay] of BOX.day) for (const [d, line] of byDay) if (want.has(d)) add(id, d, line);
  for (const d of dates) for (const [id, line] of liveLines(d)) if (!(BOX.day.has(id) && BOX.day.get(id).has(d))) add(id, d, line);
  const rows = [];
  for (const [id, lines] of byId) {
    const raw = nbaById.get(id);
    if (!raw) continue;
    const tot = {}, z = {};
    let v = 0;
    for (const [d, line] of lines) {
      for (const [k, x] of Object.entries(line)) if (k !== 'margin') tot[k] = (tot[k] || 0) + x;
      if (isPoints()) { v += lineFp(line); continue; }
      for (const [k, x] of Object.entries(catWins(line))) { z[k] = (z[k] || 0) + x; v += x; }
    }
    rows.push({ raw, g: lines.length, tot, z, v, on: (lines.find(([d]) => liveOn(raw, d)) || [])[0] || null }); // (on: the day of his game on now)
  }
  return rows;
}

// Per game: every NBA player's average game (the stats chosen under Stats used), valued as one game
function seasonRows() {
  return nbaPlayers().filter(p => (isFootball() ? p.gp : p.min)).map(p => ({ raw: nbaById.get(p.nbaId), g: p.gp || 0, tot: statLine(p), z: isPoints() ? {} : catWins(p), v: value(p), per: true }))
    .filter(r => r.raw);
}

let perfOrder = { sig: '', ids: [] }; // the rows last shown, in order
// every range, among everyone in it: 🚀 the best in each category and 🔥 the second best (as many as 3 tied),
// 🧊 the worst shooting and 🧈 the most turnovers. Shooting by what it added (makes over the league's average, so
// volume counts), everything else by the number. Per game only counts regulars (3+ games, 15+ minutes a game).
// One night's games (Today, Yesterday) can also be once-a-season: a stat in the top 0.1% of every game this season (the
// saved box scores) gets 🐐 and the 🚀 and 🔥 go to the next ones; turnovers that many, or shooting in the worst 0.1%,
// get 💩 and the 🧈 or 🧊 go to the next. Not before 1,000 games are in, so the first week isn't all goats.
const RARE = 0.001, RARE_MIN = 1000;
let rareMemo = { key: null, cut: null };
function rareCuts(cats) {
  const key = `${BOX && BOX.day.size}|${BOX && BOX.finals.size}|${cats.map(c => c.key).join()}`;
  if (rareMemo.key === key) return rareMemo.cut;
  const lines = [];
  if (BOX) for (const byDay of BOX.day.values()) for (const line of byDay.values()) lines.push(line);
  let cut = null;
  if (lines.length >= RARE_MIN) {
    cut = {};
    const q = (vals, p) => { vals.sort((a, b) => a - b); return vals[Math.min(vals.length - 1, Math.max(0, Math.floor(p * (vals.length - 1))))]; };
    for (const c of cats) {
      if (c.pct) {
        const z = lines.filter(l => l[c.att]).map(l => catWins(l)[c.key] || 0);
        if (z.length >= RARE_MIN) cut[c.key] = { hi: q(z, 1 - RARE), lo: q(z, RARE) };
      } else {
        const v = lines.map(l => lineStat(l, c.key));
        const hi = q(v, 1 - RARE);
        if (hi > 0) cut[c.key] = { hi };
      }
    }
  }
  rareMemo = { key, cut };
  return cut;
}

function perfBadges(rows, { range, day, avg, perWeek, cuts: given }) {
  const today = todayIso(), yesterday = addDays(today, -1), cats = scoreCats().filter(c => !c.fp);
  const badges = new Map();
  const span = range === 'last' ? 'last period' : 'this period';
  const night = range === 'avg' ? 'per game' : range === 'year' ? 'this season' : range === 'week' || range === 'last' ? (perWeek ? `per game ${span}` : span)
    : day === today ? 'today' : day === yesterday ? 'last night' : `on ${fmtDay(day)}`;
  const pool = avg ? rows.filter(r => r.g >= 3 && r.tot.min >= 15) : rows;
  const tiers = (list, f) => { const m = new Map(); for (const r of list) { const v = +f(r).toFixed(6); m.set(v, [...(m.get(v) || []), r]); } return [...m].sort((a, b) => b[0] - a[0]).map(x => x[1]); };
  const give = (rs, c, e, tip) => { if (rs && rs.length <= 3) for (const r of rs) badges.set(`${r.raw.id}|${c.key}`, [e, `${tip} ${night}`]); };
  // one night only: the tiers at the start of a list that are once-a-season (each tier's first row stands for it)
  const cuts = (range === 'today' || range === 'day') ? (given !== undefined ? given : rareCuts(cats)) : null;
  const rare = (g, f, at) => { let n = 0; while (n < g.length && at(f(g[n][0]))) n++; return n; };
  const RARE_TIP = 'one of the best games this season', AWFUL_TIP = 'one of the worst games this season';
  for (const c of cats) {
    const cut = cuts && cuts[c.key];
    if (c.pct) {
      const g = tiers(pool.filter(r => r.tot[c.att] && r.z[c.key] != null), r => r.z[c.key]);
      const up = cut ? rare(g, r => r.z[c.key], z => z >= cut.hi && z > 0) : 0;
      for (let k = 0; k < up; k++) give(g[k], c, '🐐', `${c.label}: ${RARE_TIP},`);
      give(g[up], c, '🚀', `Best ${c.label} shooting`);
      if (g[up] && g[up].length === 1) give(g[up + 1], c, '🔥', `2nd best ${c.label} shooting`);
      const low = [...g].reverse(), down = cut ? rare(low, r => r.z[c.key], z => z <= cut.lo && z < 0) : 0;
      for (let k = 0; k < down; k++) give(low[k], c, '💩', `${c.label}: ${AWFUL_TIP},`);
      if (low[down] && g.length > up + 1 && low[down][0].z[c.key] < 0) give(low[down], c, '🧊', `Worst ${c.label} shooting`);
      continue;
    }
    const g = tiers(pool.filter(r => lineStat(r.tot, c.key) > 0), r => lineStat(r.tot, c.key));
    const top = cut ? rare(g, r => lineStat(r.tot, c.key), v => v >= cut.hi) : 0;
    if (c.neg) {
      for (let k = 0; k < top; k++) give(g[k], c, '💩', `${fmt(lineStat(g[k][0].tot, c.key), 0)} ${c.label}: ${AWFUL_TIP},`);
      give(g[top], c, '🧈', `Most ${c.label}`);
      continue;
    }
    for (let k = 0; k < top; k++) give(g[k], c, '🐐', `${fmt(lineStat(g[k][0].tot, c.key), 0)} ${c.label}: ${RARE_TIP},`);
    give(g[top], c, '🚀', `Most ${c.label}`);
    if (g[top] && g[top].length === 1) give(g[top + 1], c, '🔥', `2nd most ${c.label}`);
  }
  return badges;
}

// The filters, behind one button: whose players (yours, the opponent's, the other teams', waivers: any of them), where
// rostered ones are in the lineup (All, Active, Bench; waivers have no lineup, so it never hides them), then position, NBA
// team (each a menu to pick any number from: `perfMenu`; `ui.perfPos` / `ui.perfTeam` are lists, empty = all; the one open
// is `ui.perfMenu`), only rookies, only injured. The button counts the filters that are on.
const PERF_WHOSE = { me: true, opp: true, other: true, fa: true };
// (the sandbox has My team and everyone else, and no lineups)
const perfWhoseKeys = () => (fxLeague() ? Object.keys(PERF_WHOSE) : ['me', 'fa']);
const perfFilterCount = () => (perfWhoseKeys().some(k => !ui.perfWhose[k]) || perfOtherTeams().picked.length ? 1 : 0) + (ui.perfSpot !== 'all' && !!fxLeague()) + !!ui.perfPos.length + !!ui.perfTeam.length + !!ui.perfOnly.rookie + !!ui.perfOnly.inj;

// The other teams (not yours, not this matchup's opponent) and which of them are picked (`ui.perfOthers`, team ids):
// none picked = all of them, and one that isn't an other team any more (another league, next week's opponent) doesn't count
function perfOtherTeams() {
  const L = fxLeague(), mine = ui.viewing ? ui.viewA : state.fxTeam;
  const opp = L && mine ? fxOpponentFor(weekStartAt(0), mine) : null;
  const teams = L ? L.teams.filter(t => t.id !== mine && !(opp && t.id === opp.id)) : [];
  return { teams, picked: ui.perfOthers.filter(id => teams.some(t => t.id === id)) };
}
// Other teams: on or off as the pills beside it, and a menu of those teams to pick any number of (the owner's ask); All
// brings every one back, None turns them off (unless nothing else is shown)
function perfOtherMenu() {
  const { teams, picked } = perfOtherTeams(), on = ui.perfWhose.other, open = ui.perfMenu === 'perfOthers';
  const text = !on || !picked.length ? 'Other teams' : picked.length === 1 ? teams.find(t => t.id === picked[0]).name : `${picked.length} teams`;
  const link = (val, l) => `<button type="button" class="link-btn quiet" data-action="perf-other" data-val="${val}">${l}</button>`;
  const canHide = on && ['me', 'opp', 'fa'].some(k => ui.perfWhose[k]);
  const foot = [(!on || picked.length) && link('all', 'All other teams'), canHide && link('none', 'None')].filter(Boolean).join('');
  const pop = open ? `<div class="pm-pop pm-list" role="group" aria-label="Other teams">${teams.map(t => { const p = on && picked.includes(t.id); return `<button type="button" class="pill${p ? ' on' : ''}" data-action="perf-other" data-val="${esc(t.id)}" aria-pressed="${p}">${esc(t.name)}</button>`; }).join('')}${foot ? `<span class="pm-all">${foot}</span>` : ''}</div>` : '';
  return `<span class="pm"><button type="button" class="pill pill-menu${on ? ' on' : ''}" data-action="perf-menu" data-menu="perfOthers" data-key="other" aria-label="Other teams: ${on ? esc(picked.length ? text : 'all') : 'hidden'}" aria-haspopup="true" aria-expanded="${open}" aria-pressed="${!!on}">${esc(text)}</button>${pop}</span>`;
}

// A menu to pick any number from (positions, teams): a pill saying what's picked, opening a box of the choices that stays
// open while they're tapped (a tap elsewhere or Escape closes it: actions.js)
function perfMenu(key, label, many, opts) {
  const picked = ui[key], open = ui.perfMenu === key;
  const text = !picked.length ? `All ${many}` : picked.length <= 2 ? opts.filter(x => picked.includes(x)).join(', ') || picked.join(', ') : `${picked.length} ${many}`;
  const pop = open ? `<div class="pm-pop${opts.length > 12 ? ' pm-grid' : ''}" role="group" aria-label="${label}">${opts.map(x => `<button type="button" class="pill${picked.includes(x) ? ' on' : ''}" data-action="perf-pick" data-menu="${key}" data-val="${esc(x)}" aria-pressed="${picked.includes(x)}">${esc(x)}</button>`).join('')}${picked.length ? `<button type="button" class="link-btn quiet pm-all" data-action="perf-pick" data-menu="${key}" data-val="">All ${many}</button>` : ''}</div>` : '';
  return `<span class="pm"><button type="button" class="pill pill-menu${picked.length ? ' on' : ''}" data-action="perf-menu" data-menu="${key}" aria-label="${label}: ${esc(text)}" aria-haspopup="true" aria-expanded="${open}">${esc(text)}</button>${pop}</span>`;
}

function perfFilters(owner, opp, rows) {
  const n = perfFilterCount(), open = ui.perfFiltOpen;
  const find = `<input id="perfQ" class="perf-q" type="search" placeholder="Find a player" aria-label="Find a player" value="${esc(ui.perfQ)}" data-input="perf-q" autocomplete="off">`;
  const btn = `<button type="button" class="pill perf-filt-btn${n ? ' on' : ''}" data-action="perf-filt" aria-expanded="${!!open}" aria-controls="perfPanel"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2 4h12M4.5 8h7M7 12h2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Filters${n ? ` <b>${n}</b>` : ''}</button>`;
  const info = infoBtn('perf');
  if (!open) return find + btn + info;
  const toggle = (k, l, title) => `<button type="button" class="pill${ui.perfWhose[k] ? ' on' : ''}" data-action="perf-whose" data-key="${k}" aria-pressed="${!!ui.perfWhose[k]}"${title ? ` title="${esc(title)}"` : ''}>${l}</button>`;
  const rostered = ['me', 'opp', 'other'].some(k => ui.perfWhose[k]);
  const spots = [['all', 'All', ''], ['active', 'Active', "In their team's starting lineup"], ['bench', 'Bench', "On their team's bench or IR"]];
  const only = (k, l, title) => `<button type="button" class="pill${ui.perfOnly[k] ? ' on' : ''}" data-action="perf-only" data-key="${k}" aria-pressed="${!!ui.perfOnly[k]}" title="${title}">${l}</button>`;
  // a row of the panel: its label only beside others (a league's Show and Lineup); Done (and Clear filters) at the end of
  // the last, on its line where there's room (the owner's ask)
  const league = owner.size && rows.length, sb = !fxLeague(); // (sb: the sandbox, My team its one team)
  const row = (label, body, tail = '') => `<div class="pp-row">${league ? `<span class="pp-label">${label}</span>` : ''}<div class="perf-filters">${body}</div>${tail}</div>`;
  const foot = `<div class="pp-foot">${n ? '<button type="button" class="link-btn pp-clear" data-action="perf-clear">Clear filters</button>' : ''}<button type="button" class="btn sm" data-action="perf-filt">Done</button></div>`;
  const panel = `<div class="perf-panel" id="perfPanel" role="group" aria-label="Filters">
    ${league ? row('Show', `${toggle('me', 'My team')}${opp ? toggle('opp', 'Opponent', opp.name) : ''}${sb ? '' : perfOtherMenu()}${sb ? toggle('fa', 'Everyone else', 'Not on My team') : toggle('fa', 'Waivers', 'Not on a roster in your league')}`) : ''}
    ${league && !sb ? row('Lineup', segBtns('Where in the lineup', 'perf-spot', 'spot', spots, ui.perfSpot, rostered ? '' : ' disabled')) : ''}
    ${row('Player', `${perfMenu('perfPos', 'Position', 'positions', POSITIONS)}${perfMenu('perfTeam', `${SPORT.name} team`, 'teams', [...new Set(NBA.players.map(p => p.team).filter(Boolean))].sort())}${only('rookie', 'Rookies', 'Only first-year players')}${only('inj', 'Injured', 'Only players on the injury report')}`, foot)}
  </div>`;
  return find + btn + info + panel;
}

function topPerformancesCard() {
  const refresh = LOCAL ? '<button class="btn sm" data-action="refresh-data">Refresh stats</button>' : '';
  const card = (head, body) => `<div class="card">${head || refresh ? `<div class="card-head">${head}${refresh}</div>` : ''}${body}</div>`;
  if (!BOX) return card('', loadingLine('Loading the latest box scores…'));
  const W = perfWhen(perfDays()), O = perfOwners();
  const rows = perfRowsFor(W), otherPick = perfOtherTeams().picked;
  const picked = perfPicked(rows, O, otherPick);
  const shown = perfShown(picked, W, O, otherPick);
  const count = `${picked.length > shown.length ? `${shown.length} of ` : ''}${picked.length} player${picked.length === 1 ? '' : 's'}`;
  // one bar: when, search, the menus and filters, then what's shown (at the end of the last line), wrapping as the screen narrows
  return card('', `<div class="perf-bar">${perfWhenPick(W)}${perfFilters(O.owner, O.opp, rows)}<p class="muted small perf-when">${perfWhenLine(W)}${rows.length ? ` · ${count}` : ''}</p></div>${perfTable(rows, picked, shown, W, O)}`);
}

// When: a menu of Today, the last game day before it, This period (the matchup's days so far) and This season (football:
// Projected first). Until one is picked: today once its games have started, else the last game day. A period or the
// season adds the games up, or (Per game) shows each player's average game: the season's from the stats chosen under
// Stats used (range 'avg', as projections use them), a period's from its games.
function perfWhen(P) {
  const today = todayIso(), yesterday = addDays(today, -1), football = isFootball();
  const opts = [football && ['proj', 'Projected'], P.today && ['today', 'Today'], P.day && ['day', P.day === yesterday ? 'Yesterday' : fmtDay(P.day)], P.week && ['week', 'This period'], P.last && ['last', 'Last period'], ['year', 'This season']].filter(Boolean);
  const want = ui.perfRange === 'avg' ? 'year' : ui.perfRange;
  const chosen = opts.some(([k]) => k === want) ? want : football && !P.started ? 'proj' : P.started || !P.day ? opts.find(([k]) => k !== 'proj')[0] : 'day';
  const period = chosen === 'week' || chosen === 'last'; // (this matchup period's games so far, or the whole one before)
  const many = period || chosen === 'year';
  const per = many && (ui.perfRange === 'avg' || ui.perfPer || (chosen === 'year' && !P.year.length)); // (no games yet: averages)
  const range = chosen === 'year' && per ? 'avg' : chosen, perWeek = period && per;
  const proj = range === 'proj', avg = range === 'avg' || proj, weekly = !perWeek && (period || range === 'year'); // weekly: several days added up
  const dates = avg ? [] : range === 'year' ? P.year : range === 'week' ? P.week : range === 'last' ? P.last : [range === 'today' ? today : P.day];
  return { football, opts, chosen, many, per, range, perWeek, proj, avg, weekly, dates, day: dates[0] };
}
// The When menu, and Totals / Per game beside it for a period or the season
function perfWhenPick({ opts, chosen, many, per }) {
  return `<div class="perf-when-pick"><select class="ctx-team perf-range" data-change="perf-range" aria-label="Show games from">${opts.map(([k, l]) => `<option value="${k}" ${k === chosen ? 'selected' : ''}>${l}</option>`).join('')}</select>${many
    ? segBtns('Totals or per game', 'perf-per', 'per', [['0', 'Totals'], ['1', 'Per game']], String(+per)) : ''}</div>`;
}
// What's shown, in words: its days (or the stats used, or the projections), and when the live scores were last read
function perfWhenLine({ football, range, proj, avg, weekly, perWeek, dates, day }) {
  const today = todayIso(), yesterday = addDays(today, -1);
  const updated = range === 'day' || range === 'last' || avg ? '' : live.error ? ` · <span class="pos-bad">ESPN: ${esc(live.error)}</span>`
    : live.at ? ` · updated ${fmtTime(live.at)}` : '';
  return proj ? 'Sleeper\'s projections for this week, in your league\'s scoring' : football && avg ? 'This season' : avg ? `${basisLabel()} · per game` : (weekly || perWeek ? `${fmtDay(dates[0])}${dates.length > 1 ? ` – ${fmtDay(dates[dates.length - 1])}` : ''}${perWeek ? ' · per game' : ''}` : `${day === yesterday ? 'Last night' : day === today ? 'Today' : ''} ${fmtDay(day)}`.trim()) + updated;
}

// Who has each player now (today's rosters): owner, data id -> team id; spot, data id -> his roster item (st, slot). A
// league's teams, or with no league the sandbox's My team (sandbox.js; no lineup, so no spot)
function rosterOwners(L = fxLeague()) {
  const owner = new Map(), spot = new Map();
  for (const [tid, r] of Object.entries((L && L.rosters) || {})) for (const x of r) if (x.nba) { owner.set(x.nba, tid); spot.set(x.nba, x); }
  if (!L && state.browse) for (const id of sbState().roster) owner.set(id, SB_ME);
  return { owner, spot };
}
// A player on no team: his status on the league's site (free agent, waivers) as a badge; nothing with no league
const faBadge = raw => (raw && raw.fx ? `<span class="badge fa">${FX_STATUS[raw.fx.st] || 'Free agent'}</span>` : '');
// Whose he is, in a list: his fantasy team (yours in orange), else faBadge. owner: rosterOwners' map
const ownerTag = (owner, id, mine = myTeamId()) => {
  const tid = owner.get(id);
  return tid ? `<span class="perf-owner${tid === mine ? ' mine' : ''}">${teamLink(tid)}</span>` : faBadge(nbaById.get(id));
};

// Who rosters each player, and where in that team's lineup he is now (active or on the bench); yours, and this matchup's
// opponent (the Dashboard's, whatever days are shown: the rosters are today's)
function perfOwners() {
  const L = fxLeague(), { owner, spot } = rosterOwners(L);
  const mine = !L ? myTeamId() : ui.viewing ? ui.viewA : state.fxTeam;
  const opp = L && owner.size && mine ? fxOpponentFor(weekStartAt(0), mine) : null;
  // where a player is: in a team's starting lineup (active), on its bench (IR included), or on no roster (waivers)
  const statusOf = id => (!spot.has(id) ? 'fa' : spot.get(id).st === 'ACTIVE' ? 'active' : 'bench');
  // one small dot for every spot, the owner's ask (Nov 27, 2026: IR and Taxi were badges beside the dots), in grays alone (red
  // stays the injury badge's): filled for the starting lineup, a ring for the bench, dotted for injured reserve, half filled for
  // the taxi squad (dashed read as dotted); its label on hover. Drawn twice: by the team's name (phones, where the table has no photos) and on the photo's
  // corner (computers): styles.css shows one
  const lineupBadge = id => {
    const x = spot.get(id);
    const [cls, t] = x.st === 'ACTIVE' ? ['active', `In the starting lineup${x.slot ? ` at ${esc(x.slot)}` : ''}`]
      : x.st === 'TAXI' ? ['taxi', 'On the taxi squad'] : x.st === 'INJURED_RESERVE' ? ['ir', 'On injured reserve'] : ['bench', 'On the bench'];
    return `<span class="lu-ico ${cls}" role="img" aria-label="${t}" title="${t}"></span>`;
  };
  // your players and the opponent's are tinted rows instead (see the row classes), so they only need the lineup badge,
  // except on IR (out of the lineup, so whose he is helps)
  const who = id => {
    const tid = owner.get(id);
    // every rostered player names his team: yours in orange, this matchup's opponent in bold (a long name is cut short
    // with "…": its whole name is its tip). The sandbox's My team has no lineup
    if (tid) return `<span class="perf-owner${tid === mine ? ' mine' : opp && tid === opp.id ? ' opp' : ''}" title="${esc(fxTeamName(tid))}">${teamLink(tid)}</span>${spot.has(id) ? ` ${lineupBadge(id)}` : ''}`;
    return faBadge(nbaById.get(id));
  };
  // whose a row's player is: yours ('me'), the opponent's, another team's, or nobody's (null: waivers)
  const teamOf = r => { const tid = owner.get(r.raw.id); return !tid ? null : tid === mine ? 'me' : opp && tid === opp.id ? 'opp' : 'other'; };
  // the photo with his spot's dot on its corner (computers); no roster, no dot
  const photo = (raw, px) => `<span class="hs-spot">${headshot({ nbaId: raw.id, name: raw.name }, px)}${spot.has(raw.id) ? lineupBadge(raw.id) : ''}</span>`;
  return { owner, mine, opp, statusOf, who, teamOf, photo };
}

// Everyone in range: Sleeper's projections, each player's average game (the season per game), a period's games per game
// (each player's games there, averaged: makes and attempts too, so his percentages stand), or the games added up
function perfRowsFor({ proj, avg, perWeek, dates }) {
  if (proj) return projRows();
  if (avg) return seasonRows();
  if (!perWeek) return perfRows(dates);
  const perGame = r => { const g = r.g || 1, by = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / g])); return { ...r, tot: by(r.tot), z: by(r.z), v: r.v / g, per: true }; };
  return perfRows(dates).map(perGame);
}

// The rows the filters keep: whose players (yours, the opponent's, the other teams', waivers: any of them) and, for
// rostered players, where they are: active or bench (IR counts as bench); waivers have no lineup, so Active or Bench leaves
// them be. Then the search (by the nickname shown too), positions, NBA teams, rookies and injured.
function perfPicked(rows, { owner, statusOf, teamOf }, otherPick) {
  const q = normName(ui.perfQ), spotOn = ui.perfSpot !== 'all' && !!fxLeague(); // (the sandbox has no lineups)
  return rows.filter(r => {
    const t = teamOf(r);
    return (!owner.size || (ui.perfWhose[t || 'fa'] && (t !== 'other' || !otherPick.length || otherPick.includes(owner.get(r.raw.id))) && (!t || !spotOn || statusOf(r.raw.id) === ui.perfSpot))) && (!q || normName(r.raw.name).includes(q) || normName(nickOf(r.raw.id, r.raw.name)).includes(q))
      && (!ui.perfPos.length || ui.perfPos.some(x => (r.raw.pos || []).includes(x))) && (!ui.perfTeam.length || ui.perfTeam.includes(r.raw.team))
      && (!ui.perfOnly.rookie || isRookie(r.raw)) && (!ui.perfOnly.inj || !!r.raw.inj);
  });
}

// The rows shown, sorted on the column picked (VAL ↑ for the worst): the top 300 over the season, 100 for a day or week,
// and 100 more each time Show more is tapped (for this list: any other sort, filter or range starts over). A live update
// keeps the rows where they were (numbers and ranks change in place; anyone new goes below) so the table doesn't jump
// while it's read; anything you do sorts it again.
function perfShown(picked, W, { mine }, otherPick) {
  const { range, perWeek, avg, dates } = W, pts = leaguePoints(), so = ui.perfSort, has = perfCols(W);
  // a column sorts by what it adds: its category contribution, or its fantasy points, so best-first works for TO too
  // (a shooting pair, "10/19 FG": its own points, lineCats); games and minutes by themselves
  const pair = lineCats().find(c => c.shot && c.key === so.key);
  const sortVal = (r, key) => (key === 'name' ? r.raw.name.toLowerCase() : key === 'v' ? r.v : key === 'gp' ? (has.gp ? r.g : r.v) : key === 'min' && has.min ? r.tot.min || 0
    : pair ? shotFp(r.tot, pair) : pts ? lineStat(r.tot, key) * (pts[key] || 0) : r.z[key] || 0);
  const sorted = sortRows(picked, r => sortVal(r, so.key), so.dir);
  const sig = [range, perWeek, dates.join(), so.key, so.dir, JSON.stringify(ui.perfWhose), otherPick.join(), ui.perfSpot, mine, ui.perfQ, ui.perfPos.join(), ui.perfTeam.join(), JSON.stringify(ui.perfOnly)].join('|');
  if (ui.perfMore.sig !== sig) ui.perfMore = { sig, n: 0 };
  const cap = (avg || range === 'year' ? 300 : 100) + ui.perfMore.n;
  let shown = sorted.slice(0, cap);
  if (live.hold && perfOrder.sig === sig) {
    const byId = new Map(picked.map(r => [r.raw.id, r])), was = new Set(perfOrder.ids);
    shown = [...perfOrder.ids.map(id => byId.get(id)).filter(Boolean), ...sorted.filter(r => !was.has(r.raw.id))].slice(0, cap);
  }
  perfOrder = { sig, ids: shown.map(r => r.raw.id) };
  return shown;
}

// Games and minutes: columns of their own after the name (under it they crowded a phone's narrow column, the owner's ask,
// Nov 23, 2026). Games for more than one day (not football's projections), minutes but in football; neither when the
// league already scores it (a MIN or GP category has its own column)
function perfCols({ football, proj, avg, perWeek, weekly }) {
  const has = new Set(lineCats().filter(c => !c.fp).map(c => c.key));
  return { gp: !proj && (avg || perWeek || weekly) && !has.has('gp1'), min: !football && !has.has('min') };
}

// What Value is shaded against: an average starter's games over these days (the season: every day since opening night;
// Per game: one). Only Value is colored: greener up to a monster night (+0.7 a game, over an average starter's games on
// these days), red below 0 (the team was better off without it: rare, so −0.25 is full red); points leagues around an
// average starter's points. tip: the column's explanation.
function perfValueScale({ football, range, avg, weekly, perWeek, dates }) {
  const today = todayIso(), pts = leaguePoints();
  const span = range === 'year' ? Math.round((Date.parse(today) - Date.parse(dates[0])) / 864e5) + 1 : dates.length;
  const expected = weekly ? (football ? 1 : WEEK_GAMES) * span / 7 : 1;
  const par = pts ? fpBase()[0] * expected : 0;
  const shadeOf = r => { const g = r.v / expected; return shade(pts ? (r.v - par) / (fpBase()[1] * Math.sqrt(expected)) : g / (g < 0 ? 0.1 : 0.28), 'var(--surface)'); };
  const e = +expected.toFixed(1);
  const over = weekly ? `${e} game${e === 1 ? '' : 's'} over these days` : 'a game';
  const tip = esc(pts ? `Fantasy points in your league; an average starter scores ${fmt(par, 1)} in ${over}`
    : avg || perWeek ? "Categories won by his average game: what it adds to winning a week's categories, against not playing"
    : `Categories won: what ${weekly ? 'his games' : 'the game'} added to winning a week's categories, against not playing (an even matchup). Below 0: his team would have done better without ${weekly ? 'them' : 'it'}`);
  return { shade: shadeOf, tip };
}

// The table: each player's games and minutes (perfCols), his line in the league's categories (its badges: the best and
// worst of the range) and his Value or fantasy points, ranked among everyone in range; under his name only whose he is
// (and a game on now: its clock or green dot); else why there's nothing (no games yet today, or nobody matches)
function perfTable(rows, picked, shown, W, { opp, who, teamOf, photo }) {
  const { proj, avg, weekly, perWeek, day } = W;
  const today = todayIso();
  if (!rows.length) {
    if (W.range !== 'today') return '';
    // today before tip-off: when the first game starts
    const first = live.games.filter(g => g.d === day && g.state === 'pre').sort((a, b) => a.start - b.start)[0];
    return `<p class="muted small" style="margin:0">${live.at || live.error ? `No games have started yet.${first ? ` First ${SPORT.game.start} ${fmtTime(first.start)}.` : ''}` : "Loading today's games…"}</p>`;
  }
  if (!shown.length) return '<p class="muted small" style="margin:0">No players match these filters.</p>';
  const pts = leaguePoints(), cats = lineCats().filter(c => !c.fp); // (a points league's shooting pair is one "10/19 FG")
  const badges = perfBadges(rows, W);
  const rank = new Map([...rows].sort((a, b) => b.v - a.v).map((r, i) => [r, i + 1]));
  const value = perfValueScale(W);
  const so = ui.perfSort;
  const th = (key, label, cls, tip) => sortTh('perf-sort', key, label, so, { cls, tip, down: so.dir < 0 });
  const has = perfCols(W), each = avg || perWeek; // (each: a game's average, not games added up)
  // the last column, VAL (value: fmtValue, no "+") or fantasy points
  const val = r => (pts ? (each ? fmt(r.v, 1) : fmtFp(r.v)) : fmtValue(r.v));
  const cell = (r, c) => {
    if (notHisCat(c, isGoalie(r.raw))) return '<td class="sc"></td>'; // (hockey: a skater's wins, a goalie's goals: blank, as on Trades)
    const b = badges.get(`${r.raw.id}|${c.key}`);
    const emo = b ? `<span class="pf-emo" aria-hidden="true">${b[0]}</span>` : '', tip = b ? ` · ${b[1]}` : '';
    if (c.shot) return `<td class="sc" title="${c.label}: ${signed(shotFp(r.tot, c), 1)} FP${r.per ? ' a game' : ''}${tip}">${emo}${shotVol(lineStat(r.tot, c.made), lineStat(r.tot, c.att), r.per ? 1 : 0)}</td>`;
    if (c.pct) {
      const [m, a] = [r.tot[c.made] || 0, r.tot[c.att] || 0];
      if (r.per) return `<td class="sc" title="${c.label}: ${fmt(m, 1)}/${fmt(a, 1)} a game${tip}">${emo}${a ? fmtPct(m / a) : '—'}</td>`;
      return `<td class="sc" title="${c.label}: ${a ? `${fmt(m / a * 100, 1)}%` : 'no attempts'}${tip}">${emo}${m}/${a}</td>`;
    }
    return `<td class="sc"${b ? ` title="${b[1]}"` : ''}>${emo}${fmt(lineStat(r.tot, c.key), r.per ? 1 : 0)}</td>`;
  };
  // a game on today: its clock (a finished one says nothing: its line is there, nothing's moving)
  const clock = r => { const st = liveStatus(r.raw, day); return st && st !== 'Final' ? st : ''; };
  return `<div class="perf-wrap${shown.length > 5 ? ' scroll' : ''}"><table class="perf-table pl-table">
      <thead><tr>${th('name', 'Player', 'pf-name')}${has.gp ? th('gp', 'GP', 'sc pf-gp', 'Games played') : ''}${has.min ? th('min', SPORT.minutes.short, 'sc pf-min', each ? `${SPORT.minutes.label} a game` : `${SPORT.minutes.label} played`) : ''}${cats.map(c => th(c.key, c.label, 'sc')).join('')}${th('v', proj ? 'Proj' : pts ? 'FP' : 'VAL', 'num pf-v', pts ? '' : 'Value')}</tr></thead>
      <tbody>${shown.map(r => `<tr class="${teamOf(r) === 'me' ? 'pf-me' : teamOf(r) === 'opp' ? 'pf-opp' : ''}">
        <td class="pf-name"${teamOf(r) === 'me' ? ' title="Your team"' : teamOf(r) === 'opp' ? ` title="Opponent: ${esc(opp.name)}"` : ''}><div class="bplayer"><span class="perf-rank">${rank.get(r)}</span>${photo(r.raw, 34)}<div class="bmain">
          <div class="bname">${playerBtn(r.raw.id, r.raw.name)}${rookieBadge(r.raw, 'by-name')}${injBadge(r.raw.inj, 'by-name')}</div>
          <div class="pmeta">${weekly && r.on ? liveDot(r.raw, r.on) : ''}${[ // (" · " only between pieces: no team, no dot left over)
            proj ? esc(r.game) : !weekly && !each && day === today ? clock(r) : '', who(r.raw.id)].filter(Boolean).join(' · ')}</div></div>${sbAddBtn(r.raw.id)}</div></td>
        ${has.gp ? `<td class="sc pf-gp">${r.g}</td>` : ''}${has.min ? `<td class="sc pf-min">${fmt(r.tot.min || 0, r.per ? 1 : 0)}</td>` : ''}${cats.map(c => cell(r, c)).join('')}
        <td class="num pf-v" style="${value.shade(r)}" data-tip="${value.tip}">${val(r)}</td>
      </tr>`).join('')}</tbody>
    </table>${picked.length > shown.length ? `<div class="pf-more"><button type="button" class="btn sm" data-action="perf-more">Show ${Math.min(100, picked.length - shown.length)} more</button></div>` : ''}</div>`;
}

/* ---------- NBA players ---------- */
function viewPlayers() {
  if (!NBA) {
    return loadingCard('Loading player data…', "If this doesn't load, the data file is missing. Run <code>python scripts/update_data.py</code> and reload.");
  }
  // the latest games come from the box scores, loaded on first need; today's as they're played
  if (!BOX) loadBoxes().then(() => { if (ui.tab === 'players') render(); }).catch(() => {});
  startLive();
  return topPerformancesCard(); // (ideas for pickups: the Matchups tab's, made against this week's matchup)
}

// A country's flag (ISO code from the daily data job), named on hover
const flagImg = iso => {
  if (!iso) return '';
  let name = iso;
  try { name = new Intl.DisplayNames(['en'], { type: 'region' }).of(iso); } catch (e) { /* the code, then */ }
  const c = iso.toLowerCase();
  return `<img class="flag" src="https://flagcdn.com/w20/${c}.png" srcset="https://flagcdn.com/w40/${c}.png 2x" width="20" height="15" alt="${esc(name)}" title="${esc(name)}" loading="lazy">`;
};
// Whose he is in the league: the fantasy team and where in its lineup, else free agent or waivers
function cardOwner(raw) {
  const L = fxLeague();
  if (!L && state.browse) return sbCardLine(raw); // the sandbox: on My team or not, followed live or not (sandbox.js)
  if (!L || !L.rosters) return '';
  for (const [tid, r] of Object.entries(L.rosters)) {
    const x = r.find(y => y.nba === raw.id);
    if (!x) continue;
    const out = {}, how = cardHow(L, raw, tid, x.fid, out);
    return `<p class="pc-owner"><b>${teamLink(tid)}</b> <span class="badge ${x.st === 'ACTIVE' ? 'active' : x.st === 'INJURED_RESERVE' ? 'bad' : 'bench'}">${x.st === 'ACTIVE' ? 'Active' : x.st === 'INJURED_RESERVE' ? 'IR' : x.st === 'TAXI' ? 'Taxi' : 'Bench'}</span>${howBadge(how, out.from)}</p>`;
  }
  const fa = faBadge(raw);
  return fa ? `<p class="pc-owner">${fa}</p>` : '';
}

// Who he is, under his photo (the owner's ask, Nov 2026: the card's top had room to spare): height, weight, then his age (moved down from the
// title, the owner's ask, Nov 20, 2026; hockey: then the hand he shoots or catches with), his draft ("Drafted 9th in 2021"; no college, the owner's
// ask, Nov 20, 2026). The daily job's, from NBA.com, NHL.com or Sleeper (no draft there). Each piece kept whole, and a line never starts with a dot.
function cardBio(raw) {
  const age = raw.born ? Math.floor((Date.now() - Date.parse(raw.born + 'T12:00:00')) / (365.25 * 864e5)) : null;
  const body = [raw.ht ? `${Math.floor(raw.ht / 12)}′${raw.ht % 12}″` : '', raw.wt ? `${raw.wt} lb` : '', age != null ? `age ${age}` : '',
    raw.sh ? `${isGoalie(raw) ? 'Catches' : 'Shoots'} ${esc(raw.sh)}` : ''].filter(Boolean).map(x => x.replace(/ /g, ' ')).join(' · ');
  const draft = raw.dft === 0 ? 'Undrafted' : Array.isArray(raw.dft) ? `Drafted ${ordinal(raw.dft[1])} in ${raw.dft[0]}` : '';
  const lines = [body, draft].filter(Boolean);
  return lines.length ? `<p class="pc-bio">${lines.map(l => `<span>${l}</span>`).join('')}</p>` : '';
}

// His categories against an average rostered player (the owner's ask, Nov 2026; a goalie against goalies, a skater against
// skaters): a bar each, green where he helps and red where he hurts, the gap in spreads among those players (the players
// BASE is made of: the league's teams × roster spots), out to 2.5. Percentages count volume, as catZ. A points league's rows
// are each scored stat's fantasy points a game (a shooting pair one row, lineCats). Not football: positions differ too much.
let profileMemo = null;
keep('sport', () => { profileMemo = null; });
function profileRows(goalie) {
  const cats = scoreCats(), sc = leaguePoints(); // (first: it brings BASE up to date)
  const key = `${goalie}`;
  if (!profileMemo || profileMemo.BASE !== BASE || profileMemo.cats !== cats) profileMemo = { BASE, cats, by: {} };
  if (profileMemo.by[key]) return profileMemo.by[key];
  const role = x => !!(x.sv || x.sa) === goalie;
  const pool = (BASE.stats || []).filter(x => !isHockey() || role(x));
  const rows = [];
  if (pool.length >= 10) {
    for (const c of sc ? lineCats() : cats) {
      if (c.fp || notHisCat(c, goalie)) continue;
      let f, avg;
      if (sc) { // fantasy points from the stat (both halves of a shooting pair)
        const pts = c.shot ? shotPoints(c) : { [c.key]: sc[c.key] };
        f = x => sum(Object.entries(pts).map(([k, v]) => statVal(x, k) * v));
      } else if (c.pct) { // makes above the average % at his volume (a rate: per hour, as GAA)
        const att = sum(pool.map(x => statVal(x, c.att)));
        avg = att ? sum(pool.map(x => statVal(x, c.made))) / att : 0;
        f = x => (c.neg ? -1 : 1) * (pctOf(x, c) - avg) * statVal(x, c.att);
      } else f = x => (c.neg ? -1 : 1) * statVal(x, c.key);
      const xs = pool.map(f), m = sum(xs) / xs.length, sd = Math.sqrt(sum(xs.map(x => (x - m) ** 2)) / xs.length);
      if (sd < 1e-6) continue; // (a stat everyone has alike says nothing)
      rows.push({ c, f, m, sd, avg: c.pct && !sc ? avg : sum(pool.map(x => statVal(x, c.key))) / pool.length });
    }
  }
  return (profileMemo.by[key] = rows);
}
function catProfile(raw) {
  if (isFootball()) return '';
  const p = nbaStats(raw);
  if (!p || !p.gp) return '';
  const goalie = isGoalie(raw), rows = profileRows(goalie);
  if (!rows.length) return '';
  const pts = isPoints(), who = `an average rostered ${goalie ? 'goalie' : isHockey() ? 'skater' : 'player'}`;
  const bars = rows.map(({ c, f, m, sd, avg }) => {
    const z = (f(p) - m) / sd, w = (Math.min(Math.abs(z), 2.5) / 2.5) * 50;
    const label = esc(c.label);
    const tip = pts ? `${fmt(f(p), 1)} FP a game from ${label}; ${who}: ${fmt(m, 1)}`
      : c.pct ? `${fmtPct(pctOf(p, c))} ${label} on ${fmt(statVal(p, c.att), 1)} ${esc(STAT_LABEL[c.att] || c.att.toUpperCase())} a game; ${who}: ${fmtPct(avg)}`
      : `${fmt(statVal(p, c.key), c.dec || 1)} ${label} a game; ${who}: ${fmt(avg, c.dec || 1)}`;
    return `<div class="cp-row" data-tip="${esc(tip)}"><span class="cp-k">${label}</span><span class="cp-bar"><span class="cp-fill ${z >= 0 ? 'up' : 'down'}" style="width:${w.toFixed(1)}%"></span></span></div>`;
  }).join('');
  return `<div class="pc-prof">${bars}</div>`;
}

// The card's line for it: the Roster tab's badge (same colors; Drafted blue, as grey is a free agent's), then the rest in grey
const HOW_BADGE = [[/^Keeper$/, 'Keeper', 'accent'], [/^Drafted · /, 'Drafted', 'info'], [/^Pickup · /, 'Pickup', 'good'], [/^Added /, 'Added', 'good'], [/^Traded /, 'Trade', 'warn'], [/^Dropped /, 'Dropped', 'bad']];
// from: the team a trade brought him from, its name a link to its card (the owner's ask, Nov 27, 2026)
function howBadge(how, from) {
  if (!how) return '';
  const b = HOW_BADGE.find(([re]) => re.test(how));
  if (!b) return `<span class="pc-how muted">${esc(how)}</span>`;
  let rest = how.replace(b[0], '') && esc(how.replace(b[0], ''));
  if (from && rest) rest = rest.replace(`from ${esc(fxTeamName(from))}`, () => `from ${teamLink(from)}`);
  return `<span class="pc-how muted"><span class="badge ${b[2]}">${b[1]}</span>${rest ? ' ' + rest : ''}</span>`;
}
// a weekly rosters' period as said on the cards: a weekly lineup period's matchup week; a daily one's day
function rosterWeekLabel(L, w) {
  const d = w.start.slice(0, 10), weekly = w.end && Date.parse(w.end.slice(0, 10)) - Date.parse(d) >= 4 * 864e5;
  const mid = addDays(d, 3); // a Fantrax week's lineups start the evening before its first matchup day
  const p = weekly && (L.periods || []).find(x => x.start <= mid && mid <= x.end);
  return p ? `week ${p.n}` : fmtDay(d);
}
// How a rostered player came to his fantasy team: kept, drafted (round and pick), a waiver add or a trade, and when.
// Weekly rosters (Fantrax, Sleeper) follow him back to the week he joined; elsewhere the draft is all there is.
// out (optional): out.from is the team a trade brought him from, for its name as a link (howBadge)
function cardHow(L, raw, tid, fid, out = {}) {
  const d = L.draft;
  const pick = d && d.picks.find(p => p[3] === raw.id && p[2] === tid);
  const fromDraft = d && d.keepers && (d.keepers[tid] || []).includes(raw.id) ? 'Keeper' : pick ? `Drafted · round ${pick[0]}, pick ${pick[1]}` : null;
  if (!hasLineupHistory(L) || fid == null) return fromDraft || (d && d.picks.length ? 'Added after the draft' : '');
  const P = rosterWeeksLoad[L.id];
  if (!P) loadRosterWeeks(L).catch(() => null).then(() => { if ($('#detailDialog').open && cardOpen === raw.id) showPlayerDetail(raw.id); });
  const weeks = P && P.done;
  if (!weeks) return fromDraft || '';
  const when = w => rosterWeekLabel(L, w);
  const on = w => (w.owner.get(fid) || {}).tid === tid;
  const last = weeks[weeks.length - 1];
  if (!on(last)) { // joined since the latest rosters
    const was = last.owner.get(fid);
    if (was) out.from = was.tid;
    return was ? `Traded from ${fxTeamName(was.tid)} · this week` : 'Pickup · this week';
  }
  let j = weeks.length - 1;
  while (j > 0 && on(weeks[j - 1])) j--;
  if (!j) return fromDraft || `On the team since ${when(weeks[0])}`;
  const prev = weeks[j - 1].owner.get(fid);
  if (prev) out.from = prev.tid;
  return prev ? `Traded from ${fxTeamName(prev.tid)} · ${when(weeks[j])}` : `Pickup · ${when(weeks[j])}`;
}
// Every game he's played this season, newest first: the saved box scores (and today's, as they're played), else
// the few the daily file keeps (preseason ones too, before the season starts)
function cardGames(raw) {
  const box = BOX && BOX.byPlayer.get(raw.id);
  // (the daily file's matchup is NBA.com's "SAC vs. BOS": the opponent alone, as the box scores' "vs BOS")
  if (!box || !box.length) return (raw.log || []).map(g => { const o = {}; NBA.logKeys.forEach((k, i) => { o[k] = g[i]; }); o.matchup = String(o.matchup || '').replace(/^[A-Z]{2,4} /, '').replace('vs.', 'vs'); return o; });
  const out = box.map(([d, st, margin, team]) => {
    const s = BOX.scores && BOX.scores.get(`${d} ${team}`);
    const matchup = s ? (s.home === team ? `vs ${s.away}` : `@ ${s.home}`) : '';
    return { ...st, date: d, matchup, wl: margin > 0 ? 'W' : margin < 0 ? 'L' : '', by: Math.abs(margin || 0) };
  });
  // today's (and any day the saved box scores don't have yet), from ESPN's feed: the matchup from its scoreboard, the
  // result once it's over, and "live" only while it's on
  for (const [d, lines] of live.lines) {
    if (!lines.has(raw.id) || box.some(g => g[0] === d)) continue;
    const g = liveGame(raw, d), home = g && g.home === raw.team;
    const vs = g ? (home ? `vs ${g.away}` : `@ ${g.home}`) : '', diff = g ? (home ? g.hs - g.as : g.as - g.hs) : 0;
    out.push({ ...lines.get(raw.id), date: d, matchup: g && g.state === 'in' ? `${vs} · live` : vs, wl: g && g.state === 'post' && diff ? (diff > 0 ? 'W' : 'L') : '', by: Math.abs(diff) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

// Where each player's season ranks among everyone's, by value per game and by this season's value added up. Per game
// counts regulars only: half the games of whoever has played the most. Kept until the stats or the scoring change.
let rankMemo = { key: null };
keep('sport', () => { rankMemo = { key: null }; });
function valueRanks() {
  const key = `${NBA.updated}|${JSON.stringify(leaguePoints() || scoreCats().map(c => c.key))}`;
  if (rankMemo.key === key) return rankMemo;
  const rows = NBA.players.map(raw => ({ id: raw.id, s: statObj(raw.cur) })).filter(x => x.s && x.s.gp)
    .map(x => ({ id: x.id, gp: Math.round(x.s.gp), per: lineValue(statLine(x.s)) }));
  const minGp = Math.max(1, Math.floor(Math.max(0, ...rows.map(x => x.gp)) / 2));
  const order = (list, f) => new Map([...list].sort((a, b) => f(b) - f(a)).map((x, i) => [x.id, i + 1]));
  const regulars = rows.filter(x => x.gp >= minGp);
  rankMemo = { key, minGp, per: order(regulars, x => x.per), perN: regulars.length, tot: order(rows, x => x.per * x.gp), totN: rows.length };
  return rankMemo;
}

// The player card's columns: [label, a season's per-game average, a game's number, the games table's label if it's another]
function cardStats(raw) {
  if (isFootball()) return (SPORT.card[raw.pos[0]] || SPORT.card.other).map(([label, k]) => [label, s => fmt(s[k] || 0), o => o[k] || 0]);
  const n = k => [k.toUpperCase(), s => fmt(s[k]), o => o[k]];
  const two = (label, k) => [label, s => fmt(s[k], 2), o => o[k]];
  const MIN = [SPORT.minutes.short, s => fmt(s.min, 1), o => Math.round(o.min)]; // (hockey: TOI)
  // hockey: the columns every card has, then any other stat the league scores (a goalie's shootout losses, a skater's
  // faceoffs or game-winners), so a game's points always show where they came from
  const statOf = (o, k) => (DERIVED[k] ? Object.entries(DERIVED[k]).reduce((t, [x, m]) => t + m * (o[x] || 0), 0) : o[k] || 0);
  const plus = (cols, goalie, shown) => [...cols, ...scoreCats().filter(c => !c.fp && !c.pct && !shown.includes(c.key) && !notHisCat(c, goalie)
    && !['gg', 'ag', 'gpim', 'gp1'].includes(c.key)).map(c => [c.label, s => fmt(statOf(s, c.key), 2), o => statOf(o, c.key)])];
  if (isGoalie(raw)) {
    const sol = scoreCats().some(c => c.key === 'sol') ? [two('SOL', 'sol')] : [];
    return plus([['GS', s => fmt(s.gs, 2), o => o.gs], MIN, two('W', 'w'), two('L', 'l'), two('OTL', 'otl'), ...sol, two('SO', 'so'), ['GA', s => fmt(s.ga, 2), o => o.ga],
      ['SV%', s => fmtPct(s.sa ? s.sv / s.sa : 0), o => `${o.sv}/${o.sa}`, 'SV'], ['GAA', s => fmt(s.gt ? s.ga / s.gt : 0, 2), o => fmt(o.gt ? o.ga / o.gt : 0, 2)]],
    true, ['gs', 'w', 'l', 'otl', 'sol', 'so', 'ga', 'sv', 'sa']);
  }
  if (isHockey()) {
    return plus([MIN, two('G', 'g'), two('A', 'a'), two('PTS', 'pts'), ['+/−', s => fmt(s.pm, 2), o => o.pm], two('SOG', 'sog'), two('HIT', 'hit'), two('BLK', 'blk'),
      two('PIM', 'pim'), ['PPP', s => fmt(s.ppg + s.ppa, 2), o => (o.ppg || 0) + (o.ppa || 0)]], false, ['g', 'a', 'pts', 'pm', 'sog', 'hit', 'blk', 'pim', 'ppp']);
  }
  // (in catOrder's order, the owner's rule, Nov 23, 2026; PF, the owner's ask that day: the daily file's few games before the box scores load have none)
  return [MIN, ['FG%', s => fmtPct(s.fga ? s.fgm / s.fga : 0), o => `${o.fgm}/${o.fga}`, 'FG'], ['FT%', s => fmtPct(s.fta ? s.ftm / s.fta : 0), o => `${o.ftm}/${o.fta}`, 'FT'],
    ['3PM', s => fmt(s.tpm), o => o.tpm], n('pts'), n('reb'), n('ast'), n('stl'), n('blk'), n('to'), ['PF', s => fmt(s.pf), o => (o.pf == null ? '—' : o.pf)]];
}
// A game's numbers as words: [the main ones, the ones in gray] (basketball: the nine categories in their order, then PF)
function gameStats(raw, o) {
  if (isFootball()) return [footballWords(o), []];
  if (isGoalie(raw)) return [[`${o.sv || 0} saves on ${o.sa || 0}`, `${o.ga || 0} GA`], [o.w ? 'Win' : o.l ? 'Loss' : o.otl ? 'OT loss' : o.sol ? 'Shootout loss' : o.so ? 'Shutout' : ''].filter(Boolean)];
  if (isHockey()) return [[`${o.g || 0} G`, `${o.a || 0} A`, `${o.sog || 0} SOG`, `${o.hit || 0} HIT`, `${o.blk || 0} BLK`], [`${(o.pm > 0 ? '+' : '') + (o.pm || 0)}`, `${o.pim || 0} PIM`]];
  return [[`${o.fgm}/${o.fga} FG`, `${o.ftm}/${o.fta} FT`, `${o.tpm} 3PM`, `${o.pts} PTS`, `${o.reb} REB`, `${o.ast} AST`, `${o.stl} STL`, `${o.blk} BLK`, `${o.to} TO`],
    o.pf == null ? [] : [`${o.pf} PF`]];
}

let cardOpen = null; // the player whose card is showing
let sportCardOpen = null;
function setCardOpen(v) { cardOpen = v; }
function setSportCardOpen(v) { sportCardOpen = v; } // the NBA (NHL, NFL) team whose card is showing
// A team's record this regular season: the saved box scores' finals, then today's games on ESPN's scoreboard once
// they're over (one of its scheduled games, so no preseason). Hockey keeps losses in overtime or a shootout apart
// (W-L-OT, as the NHL's standings), football its ties when it has one. Empty until the box scores are in.
function teamRecord(tri) {
  if (!BOX || !BOX.scores) return '';
  let w = 0, l = 0, o = 0;
  const count = (g, late) => {
    const us = g.home === tri ? +g.hs : +g.as, them = g.home === tri ? +g.as : +g.hs;
    if (us > them) w++; else if (us === them || late) o++; else l++;
  };
  for (const [key, s] of BOX.scores) if (key.endsWith(` ${tri}`) && s.hs != null && s.as != null) count(s, !!s.last && s.last !== 'REG');
  const dates = teamDates.get(tri) || new Set();
  for (const g of live.games) {
    if (g.state === 'post' && (g.home === tri || g.away === tri) && dates.has(g.d) && !BOX.scores.has(`${g.d} ${tri}`)) count(g, isHockey() && g.period > 3);
  }
  if (!w && !l && !o) return '';
  return isHockey() || o ? `${w}-${l}-${o}` : `${w}-${l}`;
}
// ----- A team's card (NBA, NHL or NFL): a team's code anywhere opens it, in the player card's popup -----
// Its next game and how many it plays this period and next, then the periods after (green more games than the average team, red fewer),
// who's out and who's done more without him, and its best players nobody in the league has. Its whole roster is the
// Players tab's, from the link at the top (the owner's ask, Nov 27, 2026: a players table here said what that tab says better).
const SCHED_AHEAD = 5; // periods shown after this one
const TC_FREE = 3; // free agents shown
// its games in each of the next few matchup periods, green or red against the average team's (its number on hover: the owner's ask,
// Nov 27, 2026, dropped from the tile), with its back-to-backs (not football's: a game a week)
function sportScheduleHtml(tri) {
  const ds = teamDates.get(tri);
  if (isFootball() || !ds || !ds.size) return '';
  const L = fxLeague(), all = [...teamDates.values()];
  const cells = weekShifts().filter(x => x > 0).slice(0, SCHED_AHEAD).map(sh => {
    const start = weekStartAt(sh), dates = matchDates(start), p = L && L.periods ? fxPeriodFor(start) : null;
    if (!dates.length) return '';
    const n = dates.filter(d => ds.has(d)).length, avg = sum(all.map(t => dates.filter(d => t.has(d)).length)) / all.length;
    const b2b = dates.filter(d => ds.has(d) && ds.has(addDays(d, -1))).length;
    const po = !!(p && L.playoffPeriod && p.n >= L.playoffPeriod);
    const tone = n - avg >= 0.75 ? ' more' : avg - n >= 0.75 ? ' fewer' : '';
    const span = `${fmtMonthDay(dates[0])} – ${fmtMonthDay(dates[dates.length - 1])}`;
    const tip = `${p ? `Period ${p.n}${po ? ' (playoffs)' : ''}, ` : ''}${span}: ${n} game${n === 1 ? '' : 's'}, the average team ${fmt(avg, 1)}${b2b ? `; ${b2b} on the second night of a back-to-back` : ''}`;
    return `<div class="tc-per${tone}${po ? ' po' : ''}" title="${esc(tip)}"><span class="k">${p ? `${po ? 'Playoffs ' : 'Period '}${p.n}` : fmtMonthDay(dates[0])}</span><b>${n}</b>${b2b ? `<span class="tc-per-s">${b2b} B2B</span>` : ''}</div>`;
  }).filter(Boolean);
  return cells.length ? `<div><h3 class="sub">Games ahead</h3><div class="tc-pers">${cells.join('')}</div></div>` : '';
}
// Who's on the injury report, worst first, and for a regular, the teammates who've done more in the games he missed: each
// one's average game (VAL, or fantasy points) and minutes without him against with him, from the box scores (3+ games each)
function sportOutHtml(tri) {
  const team = nbaPlayers().filter(p => p.team === tri);
  const hurt = sortDesc(team.filter(p => p.inj), p => (p.inj.status === 'Out' ? 1e6 : 0) + seasonTotal(nbaById.get(p.nbaId)).v).slice(0, 6);
  const head = `<h3 class="sub">Who's out</h3>`;
  if (!hurt.length) return `<div>${head}<p class="muted small" style="margin:0">No one on the injury report.</p></div>`;
  const played = id => ((BOX && BOX.byPlayer.get(id)) || []).filter(g => g[3] === tri && (g[1].min || 0) > 0);
  const dates = BOX ? [...BOX.finals].filter(x => x.slice(11) === tri).map(x => x.slice(0, 10)) : [];
  const per = v => (isPoints() ? `${signed(v, 1)} FP` : `${signed(v, 2)} VAL`);
  const splits = H => {
    const mine = played(H.nbaId), on = new Set(mine.map(g => g[0]));
    const missed = dates.filter(d => !on.has(d)).length;
    const regular = mine.length && median(mine.map(g => g[1].min || 0)) >= (SPORT.minutes || {}).starter; // (football: no minutes, and no splits)
    if (isFootball() || isGoalie(H) || !regular || missed < 3) return { missed, gains: [] };
    const gains = team.filter(T => T !== H && !isGoalie(T)).map(T => {
      const g = played(T.nbaId), off = g.filter(x => !on.has(x[0])), with_ = g.filter(x => on.has(x[0]));
      if (off.length < 3 || with_.length < 3) return null;
      const v = xs => mean(xs.map(x => lineValue(x[1]))), m = xs => mean(xs.map(x => x[1].min || 0));
      return { T, gain: v(off) - v(with_), minWith: m(with_), minOff: m(off), n: off.length };
    }).filter(x => x && x.gain > 0);
    return { missed, gains: sortDesc(gains, x => x.gain).slice(0, 2) };
  };
  const row = H => {
    const { missed, gains } = splits(H);
    const why = [H.inj.label || H.inj.status, dates.length && missed ? `missed ${missed} of ${dates.length}` : ''].filter(Boolean).map(esc).join(' · ');
    const without = gains.map(x => `${playerBtn(x.T.nbaId, x.T.name, esc(nameShown(x.T.name, x.T.nbaId, 'last')))} <b class="pos-good">${per(x.gain)}</b> <span class="muted">a game, ${Math.round(x.minWith)} → ${Math.round(x.minOff)} min</span>`);
    return `<div class="tc-out"><div class="bplayer">${headshot(H, 28)}<div class="bmain"><div class="bname">${playerBtn(H.nbaId, H.name)}${injBadge(H.inj)}</div>
      <div class="pmeta">${posTags(H.pos)} · ${why}</div>${without.length ? `<div class="tc-without small">Without him: ${without.join('<span class="tc-sep"> · </span>')}</div>` : ''}</div></div></div>`;
  };
  return `<div>${head}${hurt.map(row).join('')}</div>`;
}
// Its best players on no fantasy team in the league (by value over the season), and how many of its players are rostered
function sportFreeHtml(tri) {
  const L = fxLeague();
  if (!L || !L.rosters) return '';
  const { owner } = rosterOwners(), team = nbaPlayers().filter(p => p.team === tri);
  const tot = new Map(team.map(p => [p, seasonTotal(nbaById.get(p.nbaId))]));
  const free = sortDesc(team.filter(p => !owner.has(p.nbaId) && tot.get(p).gp), p => tot.get(p).v).slice(0, TC_FREE);
  const head = `<h3 class="sub">Free agents <span class="muted small">${team.filter(p => owner.has(p.nbaId)).length} of ${team.length} on fantasy teams</span></h3>`;
  if (!free.length) return `<div>${head}<p class="muted small" style="margin:0">Everyone of theirs who has played is on a fantasy team.</p></div>`;
  const rows = free.map(p => {
    const raw = nbaById.get(p.nbaId), { gp, v } = tot.get(p);
    return `<tr><td><div class="bplayer">${headshot(p, 28)}<div class="bmain"><div class="bname">${playerBtn(p.nbaId, p.name)}${raw ? injBadge(raw.inj) : ''}</div>
        <div class="pmeta">${posTags(p.pos)} · ${faBadge(raw) || 'Free agent'}</div></div></div></td>
      <td class="num muted">${gp}</td><td class="num"><b class="${v < 0 && !isPoints() ? 'pos-bad' : ''}">${fmtTotal(v)}</b></td></tr>`;
  }).join('');
  return `<div>${head}<div class="table-wrap"><table class="tc-table tc-free"><thead><tr><th>Player</th><th class="num">GP</th><th class="num" data-tip="${esc(seasonTotalTip())}">${totalLabel()}</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
function sportTeamBody(tri) {
  const t = teamInfo(tri);
  const next = weekShifts().filter(x => x > 0)[0], nextDates = next ? matchDates(weekStartAt(next)) : [];
  const nextN = t && nextDates.length ? nextDates.filter(d => (t.dates || []).includes(d)).length : null;
  // (Games next period only when Games ahead doesn't show it, the first of its periods)
  const ahead = sportScheduleHtml(tri), three = !isFootball() && !ahead;
  const tiles = `<div class="proj-grid tc-tiles${three ? '' : ' two'}">
      <div class="proj"><div class="k">Next game</div><div class="v">${t && t.next ? linkTeams(nextGame(t.next)) : '—'}</div></div>
      <div class="proj"><div class="k">Games left this week</div><div class="v">${t ? t.left : '—'}</div></div>
      ${three ? `<div class="proj"><div class="k">Games next period</div><div class="v">${nextN == null ? '—' : nextN}</div></div>` : ''}
    </div>`;
  // (the whole team on the Players tab first: the owner's ask, Nov 27, 2026, the link near the top; each part 16 px apart: .tc-body)
  return `<div class="tc-body"><div class="tc-links"><button type="button" class="link-btn" data-action="team-players" data-team="${esc(tri)}">See ${esc(tri)} on the Players tab</button></div>
    ${tiles}${ahead}${sportOutHtml(tri)}${sportFreeHtml(tri)}</div>`;
}
function showSportTeamCard(tri) {
  if (!NBA || !tri) return;
  $('#detailBody').innerHTML = sportTeamBody(tri);
  // the title: its name, then its record (filled in once the box scores are in, if they weren't yet; no code: the name says it)
  const name = (SPORT.teamNames || {})[tri] || tri;
  const recTip = isHockey() ? 'Wins-losses-overtime losses' : isFootball() ? 'Wins-losses(-ties)' : 'Wins-losses';
  // its games in each of the league's playoff periods still to play (not football's: a game a week)
  const slate = isFootball() ? null : playoffSlate(tri), P = slate && playoffDays();
  const poTip = slate && `Its games in each playoff period${P.started ? ' still to play (this one: the games it has left)' : ''}`;
  const title = () => {
    const rec = teamRecord(tri);
    // (dt-team: a bigger logo, and the record set off by a line on the same row; a long name gives way)
    return `<span class="dt-name dt-team">${IMG && IMG.logos[tri] ? teamLogo(tri, 32) : ''}${esc(name)}</span>${rec ? `<span class="dt-bio dt-team-rec"><span class="dt-rec" title="${recTip}, this regular season">${rec}</span></span>` : ''}${slate && slate.length ? `<span class="dt-bio dt-team-rec dt-team-po" title="${poTip}">Playoff Games: <span class="dt-rec">${slate.join('-')}</span></span>` : ''}`;
  };
  $('#detailTitle').innerHTML = title();
  cardOpen = null;
  sportCardOpen = tri;
  const d = $('#detailDialog');
  if (!d.open) d.showModal();
  if (!BOX) loadBoxes().then(() => { if (d.open && sportCardOpen === tri) { $('#detailTitle').innerHTML = title(); $('#detailBody').innerHTML = sportTeamBody(tri); } }).catch(() => {});
}

function showPlayerDetail(nbaId) {
  // the season's box scores, the first time a card needs them
  if (!BOX && NBA) loadBoxes().then(() => { if ($('#detailDialog').open && cardOpen === nbaId) showPlayerDetail(nbaId); }).catch(() => {});
  const raw = nbaById.get(nbaId);
  if (!raw) return;
  if (cardOpen !== nbaId) ui.cardSort = { key: 'date', dir: -1 }; // (another player's card: his games newest first)
  const t = teamInfo(raw.team);
  const lines = [[NBA.season, String(NBA.season).slice(2), statObj(raw.cur)], ['Last 10', 'L10', statObj(raw.l10)], [NBA.prevSeason, String(NBA.prevSeason).slice(2), statObj(raw.prev)]]
    .filter(([, , s]) => s && s.gp);
  // value as Performances counts it (categories won against not playing, or fantasy points): per game, and this season's games added up
  const VAL = isPoints() ? 'FP' : 'VAL';
  const valTip = esc(isPoints() ? 'Fantasy points in your league' : "Categories won: what a game adds to winning a week's categories, against not playing (an even matchup). Below 0: his team would have done better without it");
  const valCell = (v, d) => `<td class="num${v < 0 && !isPoints() ? ' pos-bad' : ''}" data-tip="${valTip}"><b>${fmtValue(v, d)}</b></td>`;
  const perGameVal = s => lineValue(statLine(s));
  const cur = statObj(raw.cur);
  const season = cur && cur.gp ? { per: perGameVal(cur), gp: Math.round(cur.gp) } : null;
  // phones: stats down the side, seasons across
  const CS = cardStats(raw), AVG = [['GP', s => Math.round(s.gp)], ...CS];
  const avgNarrow = lines.length ? `<table class="pc-avg show-sm"><thead><tr><th></th>${lines.map(([, short]) => `<th class="num">${esc(short)}</th>`).join('')}</tr></thead>
    <tbody>${AVG.map(([label, f]) => `<tr><td><b>${label}</b></td>${lines.map(([, , st]) => `<td class="num">${f(st)}</td>`).join('')}</tr>`).join('')}
    <tr><td><b>${VAL}</b></td>${lines.map(([, , st]) => valCell(perGameVal(st))).join('')}</tr></tbody></table>` : '';
  const rows = lines.map(([l, , s]) => [l, s])
    .map(([l, s]) => `<tr><td><b>${l}</b></td>${AVG.map(([, f]) => `<td class="num">${f(s)}</td>`).join('')}${valCell(perGameVal(s))}</tr>`).join('');
  // his games, by the column picked (Games' headers; newest first until then). A made-attempted stat sorts by the makes.
  const so = ui.cardSort, num = v => { const m = String(v).match(/^(-?[\d.]+)\/(\d+)$/); return m ? +m[1] + +m[2] / 1e4 : parseFloat(v) || 0; };
  const sortVal = o => (so.key === 'date' ? o.date : so.key === 'val' ? lineValue(o) : num(CS[+so.key][2](o)));
  const games = sortRows(cardGames(raw).sort((a, b) => (a.date < b.date ? 1 : -1)), sortVal, so.dir); // (ties newest first)
  // phones: each game as a short block
  const preBadge = o => (o.type === 'PRE' ? ' <span class="badge">Pre</span>' : '');
  // a game in one piece, "20/11 @ DET" (day/month): green won, red lost, by how much on hover (the owner's ask, Nov 23, 2026:
  // one column for the date, opponent and result, the room PF takes)
  const gameTxt = o => {
    const tip = o.wl ? ` title="${o.wl === 'W' ? 'Won' : 'Lost'}${o.by ? ` by ${o.by}` : ''}"` : '';
    return `<span class="pc-game${o.wl === 'W' ? ' pos-good' : o.wl === 'L' ? ' pos-bad' : ''}"${tip}>${o.date.slice(8, 10)}/${o.date.slice(5, 7)} ${linkTeams(esc(o.matchup))}</span>${preBadge(o)}`;
  };
  const gameWorthTxt = v => `<span class="${v < 0 && !isPoints() ? 'pos-bad' : ''}" data-tip="${valTip}">${fmtValue(v)} ${VAL}</span>`;
  const gamesNarrow = games.length ? `<ul class="pc-games show-sm pc-games-wrap">${games.map(o => { const v = lineValue(o); return `<li>
      <div class="pc-g-top"><b>${gameTxt(o)}</b><span class="pc-g-val">${gameWorthTxt(v)}</span></div>
      <div>${[...(o.min != null ? [`${Math.round(o.min)} min`] : []), ...gameStats(raw, o)[0]].map(x => `<span>${x}</span>`).join(' · ')}</div>
      ${(g => (g.length ? `<div class="muted">${g.join(' · ')}</div>` : ''))(gameStats(raw, o)[1])}</li>`; }).join('')}</ul>` : '';
  const logs = games.map(o => `<tr><td>${gameTxt(o)}</td>${CS.map(([, , g]) => `<td class="num">${g(o)}</td>`).join('')}${valCell(lineValue(o))}</tr>`).join('');
  // the tile after Next game: a goalie's starts still to come, football's projected week (the rest: games left, below)
  const thisWeek = matchDates(weekStartAt(0));
  const statCols = [...CS, VAL].map(() => '<col>').join(''); // (the same stat columns in both tables, so they line up)
  const goalieTile = () => {
    const left = raw.inj && raw.inj.status === 'Out' ? 0 : expectedGames({ ...raw, nbaId: raw.id }, thisWeek.filter(d => d >= todayIso() && !gameFinal(raw, d)));
    // (none: a plain 0, not "about 0.0"; one game left: "of 1 game")
    return `<div class="proj" data-tip="${esc("From his share of his team's recent starts, and who played the night before")}"><div class="k">Starts left this week</div><div class="v">${t ? (left < 0.05 ? '0' : `about ${fmt(left, 1)}`) : '—'}</div><div class="pc-rank">${t ? (t.left ? `of ${t.left} game${t.left === 1 ? '' : 's'}` : 'no games left') : ''}</div></div>`;
  };
  const footballTile = () => { const p = playerFromRaw(raw); return `<div class="proj"><div class="k">Projected this week</div><div class="v">${gamesIn(p, thisWeek) ? fmt(footballPts(p, thisWeek), 1) : 'Bye'}</div></div>`; };
  $('#detailBody').innerHTML = `
    <div class="detail-head pc-top">
      ${(() => { const bio = cardBio(raw); return bio ? `<div class="pc-side">${playerPhoto(raw)}${bio}</div>` : playerPhoto(raw); })()}
      ${(() => { const who = cardOwner(raw) + catProfile(raw); return who ? `<div class="pc-who">${who}</div>` : ''; })()}
      <div class="proj-grid pc-tiles">
        <div class="proj"><div class="k">Next game</div><div class="v">${t && t.next ? linkTeams(nextGame(t.next)) : '—'}</div>${isGoalie(raw) && t && t.next ? `<div class="pc-rank">${startWords(raw, t.next.date)}</div>` : ''}</div>
        ${isGoalie(raw) ? goalieTile() : isFootball() ? footballTile()
      : `<div class="proj"><div class="k">Games left this week</div><div class="v">${t ? t.left : '—'}</div></div>`}
        ${isFootball() ? '' : (() => {
          // the next matchup period's games (its team's schedule), for planning next week's lineup
          const next = weekShifts().filter(x => x > 0)[0], dates = next ? matchDates(weekStartAt(next)) : [];
          if (isGoalie(raw)) { // his likely starts, as Matchups counts him, out of his team's games
            const p = playerFromRaw(raw), n = dates.length ? gamesIn(p, dates) : 0;
            return `<div class="proj" data-tip="${esc("From his share of his team's recent starts, and who played the night before")}"><div class="k">Starts next period</div><div class="v">${dates.length ? (n ? `about ${fmt(expectedGames(p, dates), 1)}` : '0') : '—'}</div><div class="pc-rank">${dates.length ? `of ${n} game${n === 1 ? '' : 's'}` : ''}</div></div>`;
          }
          return `<div class="proj"><div class="k">Games next period</div><div class="v">${dates.length ? gamesIn(playerFromRaw(raw), dates) : '—'}</div></div>`;
        })()}
        ${isFootball() ? '' : (() => {
          // his team's games in each of the league's playoff periods still to play, as on its card (none once they're over)
          const P = playoffDays(), slate = P && playoffSlate(raw.team, P);
          return P ? `<div class="proj pc-po" data-tip="${esc(`His team's games in each playoff period${P.started ? ' still to play (this one: the games it has left)' : ''}`)}"><div class="k">Playoff games</div><div class="v">${slate && slate.length ? slate.join('-') : '—'}</div></div>` : '';
        })()}
        ${(() => {
          // his value, and under it his rank among every NBA player this season (per game: regulars only)
          const R = valueRanks(), per = R.per.get(raw.id), tot = R.tot.get(raw.id);
          const rank = (n, of, tip) => `<div class="pc-rank" data-tip="${esc(tip)}">${n ? `#${n} of ${of}` : season ? `ranked with ${R.minGp}+ G` : ''}</div>`;
          return `<div class="proj pc-val" data-tip="${valTip}"><div class="k">${VAL} per game</div><div class="v${season && season.per < 0 && !isPoints() ? ' pos-bad' : ''}">${season ? fmtValue(season.per) : '—'}</div>${rank(per, R.perN, `Among the ${R.perN} ${SPORT.name} players with ${R.minGp}+ games this season, keepers and free agents included (the Draft tab ranks only the league's draft picks)`)}</div>
        <div class="proj pc-val" data-tip="${valTip}"><div class="k">${VAL} this season</div><div class="v">${season ? `${fmtValue(season.per * season.gp, 1)} <span class="muted small">in ${gamesTag(season.gp)}</span>` : '—'}</div>${tot ? rank(tot, R.totN, `Among the ${R.totN} ${SPORT.name} players who've played this season, by ${isPoints() ? 'fantasy points' : 'value'} added up`) : ''}</div>`;
        })()}
      </div>
    </div>
    ${raw.inj ? `<div class="alert ${raw.inj.status === 'Out' ? 'bad' : 'warn'}" style="margin-top:12px"><span class="dot"></span><span class="grow small"><b>${esc(raw.inj.label)}</b>${raw.inj.note ? `: ${esc(raw.inj.note)}` : ''} <span class="muted">${[injWhen(raw.inj) || (raw.inj.date ? fmtDay(raw.inj.date) : ''), 'ESPN'].filter(Boolean).join(' · ')}</span></span></div>` : ''}
    <h3 class="sub" style="margin-top:16px">Per-game averages</h3>
    ${avgNarrow}${rows ? `<div class="table-wrap hide-sm pc-log-wrap"><table class="pc-log"><colgroup><col class="c-label"><col class="c-gp">${statCols}</colgroup><thead><tr><th></th>${AVG.map(([h]) => `<th class="num">${h}</th>`).join('')}<th class="num">${VAL}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted small">No ${SPORT.name} regular-season stats yet.</p>`}
    <h3 class="sub" style="margin-top:16px">Games${games.length ? ` <span class="muted small">${games.length}</span>` : ''}</h3>
    ${gamesNarrow}${logs ? `<div class="table-wrap hide-sm pc-games-wrap pc-log-wrap"><table class="pc-log"><colgroup><col class="c-game">${statCols}</colgroup><thead><tr>${sortTh('card-sort', 'date', 'Game', so, { cls: '', down: so.dir < 0 })}${CS.map(([h, , , gh], i) => sortTh('card-sort', String(i), gh || h, so, { down: so.dir < 0 })).join('')}${sortTh('card-sort', 'val', VAL, so, { down: so.dir < 0 })}</tr></thead><tbody>${logs}</tbody></table></div>` : '<p class="muted small">No games played yet this season.</p>'}`;
  const d = $('#detailDialog');
  cardOpen = nbaId;
  sportCardOpen = null;
  // his name, and who he is: team, positions, country, years in the league (no jersey number, and his age is under the photo
  // beside his weight, cardBio: the owner's ask, Nov 20, 2026; his injury, if any, is the note under the photo, its word first)
  // (each piece kept whole: a phone breaks the line only between them, never "1 yr in / league")
  const bio = [raw.team ? teamBtn(raw.team) : '', posTags(raw.pos), flagImg(raw.nat),
    raw.pos[0] === 'DEF' ? '' : raw.exp ? `${raw.exp} ${raw.exp === 1 ? 'yr' : 'yrs'} in league` : 'Rookie'];
  $('#detailTitle').innerHTML = `<span class="dt-name">${esc(raw.name)}</span><span class="dt-bio">${bio.filter(Boolean).map(x => `<span class="dt-bit">${x}</span>`).join(' · ')}</span>`;
  if (!d.open) d.showModal();
}

export {
  lineStat,
  lineFp,
  lineValue,
  statLine,
  perfDays,
  perfRows,
  seasonRows,
  perfOrder,
  RARE,
  RARE_MIN,
  rareMemo,
  rareCuts,
  perfBadges,
  PERF_WHOSE,
  perfWhoseKeys,
  perfFilterCount,
  perfOtherTeams,
  perfOtherMenu,
  perfMenu,
  perfFilters,
  topPerformancesCard,
  perfWhen,
  perfWhenPick,
  perfWhenLine,
  rosterOwners,
  faBadge,
  ownerTag,
  perfOwners,
  perfRowsFor,
  perfPicked,
  perfShown,
  perfCols,
  perfValueScale,
  perfTable,
  viewPlayers,
  flagImg,
  cardOwner,
  cardBio,
  profileMemo,
  profileRows,
  catProfile,
  HOW_BADGE,
  howBadge,
  rosterWeekLabel,
  cardHow,
  cardGames,
  rankMemo,
  valueRanks,
  cardStats,
  gameStats,
  cardOpen,
  sportCardOpen,
  setCardOpen,
  setSportCardOpen,
  teamRecord,
  SCHED_AHEAD,
  TC_FREE,
  sportScheduleHtml,
  sportOutHtml,
  sportFreeHtml,
  sportTeamBody,
  showSportTeamCard,
  showPlayerDetail,
};
// tests/harness.js writes module bindings through this (the page itself never calls it)
export function __set(n, v) { switch (n) { case 'perfOrder': perfOrder = v; break; case 'rareMemo': rareMemo = v; break; case 'profileMemo': profileMemo = v; break; case 'rankMemo': rankMemo = v; break; case 'cardOpen': cardOpen = v; break; case 'sportCardOpen': sportCardOpen = v; break; default: throw new Error('cannot set ' + n); } }
