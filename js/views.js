// League Layer: Roster, Standings, Season totals (Trades: trades.js; the box scores they count: boxscores.js).
// js/*.js are ES modules, loaded by index.html; each imports what it uses (the order no longer matters).
'use strict';

import { leagueLineupMode } from './leagues.js?v=__BUILD__';
import { pickName } from './trades.js?v=__BUILD__';
import { infoBtn } from './info.js?v=__BUILD__';
import { DERIVED, SPORT, STAT_LABEL, isFootball } from './sports.js?v=__BUILD__';
import { $, dropKept, esc, fantasyPoints, fmt, fmtAmount, fmtFp, fmtPct, fmtTime, fmtValue, headshot, inCatOrder, injBadge, inlinePlayer, isPoints, isRoto, keep, leaguePoints, lineCats, loaderMark, loadingLine, nameShown, onBoot, pctOf, playerBtn, posTags, scoreCats, shade, shadeProb, shotPoints, shotVol, signed, slotColor, sortDesc, statOf, statVal, state, store, sum, teamBtn, teamLink, ui, value } from './core.js?v=__BUILD__';
import { NBA, addDays, fmtTotal, gamesIn, matchDates, matchupScoring, mostCatsWins, nbaById, periodOver, seasonTotal, seasonTotalTip, totalLabel, weekStartAt } from './nba.js?v=__BUILD__';
import { fxLeague, fxOpponentFor, fxPickable, fxTeamName, fxTeamSide, hasLineupHistory, myTeamId, readLeagueCache, sourceName, viewingLeague } from './fantrax.js?v=__BUILD__';
import { sleeperWeekNow, slpEstimated, slpGet } from './sleeper.js?v=__BUILD__';
import { footballPts } from './football.js?v=__BUILD__';
import { fxTime, render, seasonCtx, standingOf, waiverLine } from './render.js?v=__BUILD__';
import { allPlayRecords, countedRows, curAwards, curSeasonLeague, draftImpact, gameLine, gameLogs, loadCurSeason, loadGameLog, loadRosterWeeks, periodDays, pickupImpact, weekScore } from './history.js?v=__BUILD__';
import { HOW_BADGE, cardHow, rosterWeekLabel, setCardOpen, setSportCardOpen } from './players.js?v=__BUILD__';
import { fmtRotoPts, rotoCardStanding, rotoStandingsCard } from './roto.js?v=__BUILD__';
import { mean } from './trends.js?v=__BUILD__';
import { draftData } from './draft.js?v=__BUILD__';
const DRAFT_MODE_KEY = 'league-layer-draft-mode';
onBoot(() => { ui.draftMode = store.get(DRAFT_MODE_KEY) || 'game'; });

const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// A team's real per-game numbers: counting stats per player, FG%/FT% from makes ÷ attempts
function teamRaw(players) {
  const n = players.length || 1;
  const out = {};
  for (const c of scoreCats()) {
    if (c.fp) out.fp = sum(players.map(p => fantasyPoints(p))) / n;
    else if (c.pct) {
      const att = sum(players.map(p => statVal(p, c.att)));
      out[c.key] = att ? sum(players.map(p => statVal(p, c.made))) / att : 0;
    } else out[c.key] = sum(players.map(p => statVal(p, c.key))) / n;
  }
  // a points league's shooting pair (lineCats): makes and attempts per player, and its points (what it's ranked on) under `fgm:fp`
  for (const c of lineCats()) {
    if (!c.shot) continue;
    for (const k of [c.made, c.att]) out[k] = sum(players.map(p => statVal(p, k))) / n;
    out[`${c.key}:fp`] = sum(players.map(p => fantasyPoints(p, shotPoints(c)))) / n;
  }
  return out;
}

const fmtRaw = (c, v) => (c.pct ? fmtPct(v) : fmt(v, 1));
// a category's number in a team's per-player line (teamRaw): a shooting pair's as "4.8/10.2"
const rawShown = (c, raw) => (c.shot ? shotVol(raw[c.made], raw[c.att]) : fmtRaw(c, raw[c.key]));

// ----- A fantasy team's card: category strengths (was a card on Standings, for your own team only) -----
// Each team's best players by their season's value (seasonTotal), as many as the league starts (injured reserve left out):
// an end-of-bench player, a one-off start or a game or two doesn't move it. Per category: the team's number, the league's
// average, how far from it (in team-to-team spreads), its rank and every team on one line; a row opens to who helped and hurt
function teamStrengths(tid) {
  const N = state.slots.length;
  const top = id => { const s = fxTeamSide(id), il = new Set(s.il); return sortDesc(s.players.filter(p => !il.has(p.id)), p => seasonTotal(nbaById.get(p.nbaId)).v).slice(0, N); };
  const teams = fxPickable().map(t => { const ps = top(t.id); return { id: t.id, name: t.name, ps, raw: teamRaw(ps) }; }).filter(t => t.ps.length);
  const me = teams.find(t => t.id === tid), n = teams.length;
  if (!me || n < 2) return '';
  const rows = lineCats().map(c => {
    const key = c.shot ? `${c.key}:fp` : c.key; // (a shooting pair by its points)
    const vals = teams.map(t => t.raw[key]);
    const mean = sum(vals) / n;
    const sd = Math.sqrt(sum(vals.map(v => (v - mean) ** 2)) / n) || 1e-9;
    // how far each team is from the league average, in team-to-team spreads (fewer TO is better)
    const gap = v => (c.neg ? -1 : 1) * (v - mean) / sd;
    const z = gap(me.raw[key]);
    const rank = teams.filter(t => gap(t.raw[key]) - z > 1e-9).length + 1;
    // who helps or hurts: each player's own number against the league average shown in this row.
    // For FG%/FT% that's makes above or below average at the player's volume.
    const att = c.att;
    const num = p => (c.fp ? fantasyPoints(p) : c.shot ? fantasyPoints(p, shotPoints(c)) : statOf(p, c));
    const vol = p => shotVol(statVal(p, c.made), statVal(p, c.att));
    const impact = p => (c.neg ? -1 : 1) * (c.pct ? (pctOf(p, c) - mean) * statVal(p, att) : num(p) - mean);
    const byImpact = sortDesc(me.ps.map(p => ({ p, d: impact(p) })), x => x.d);
    const big = c.pct ? 0.1 : Math.max(0.1, Math.abs(mean) * 0.1);
    const drivers = byImpact.filter(x => x.d > big).slice(0, 2);
    const drag = byImpact.filter(x => x.d < -big).slice(-1);
    const tip = x => c.pct
      ? `${x.p.name}: ${fmtPct(pctOf(x.p, c))} on ${fmt(statVal(x.p, att), 1)} attempts a game, ${fmt(Math.abs(x.d), 1)} ${x.d > 0 ? 'more' : 'fewer'} makes a game than the league average of ${fmtPct(mean)} would give`
      : c.shot ? `${x.p.name}: ${vol(x.p)} ${c.label} a game, ${signed(num(x.p), 1)} FP, vs the league average of ${signed(mean, 1)} per player`
      : `${x.p.name}: ${fmt(num(x.p), 1)} ${c.label} a game vs the league average of ${fmt(mean, 1)} per player`;
    const csName = x => `<button type="button" class="link-btn cs-name" data-action="player-detail" data-nba="${x.p.nbaId}">${inlinePlayer(x.p, esc(nameShown(x.p.name, x.p.nbaId, 'last')))}</button>`;
    const csNum = x => `<b class="${x.d > 0 ? 'pos-good' : 'pos-bad'}">${c.pct ? fmtPct(pctOf(x.p, c)) : c.shot ? vol(x.p) : fmt(num(x.p), 1)}</b>`;
    const csAtt = x => (c.pct ? `<span class="muted small"> on ${fmt(statVal(x.p, att), 1)} ${att.toUpperCase()}</span>` : '');
    const who = list => list.map(x => `<span class="cs-p" title="${esc(tip(x))}">${csName(x)}${csNum(x)}${csAtt(x)}</span>`).join('');
    const w = Math.min(Math.abs(z) / 2, 1) * 50; // bar edge = 2 spreads from the league average
    const pos = v => ((Math.max(-2.5, Math.min(2.5, gap(v))) + 2.5) / 5) * 100;
    const open = ui.csOpen.has(c.key);
    // the league's average (a shooting pair's: its makes and attempts, averaged over the teams)
    const avgShown = c.shot ? shotVol(sum(teams.map(t => t.raw[c.made])) / n, sum(teams.map(t => t.raw[c.att])) / n) : fmtRaw(c, mean);
    // every team on one line: this card's team the big dot, your own team orange (orange is only ever your team)
    const dot = t => `<span class="sdot${t.id === tid ? ' this' : ''}${t.id === state.fxTeam ? ' me' : ''}" style="left:${pos(t.raw[key]).toFixed(1)}%" title="${esc(t.name)}${t.id === state.fxTeam ? ' (you)' : ''}: ${rawShown(c, t.raw)}"></span>`;
    return `<tr class="cs-row" data-action="cs-toggle" data-cat="${c.key}" aria-expanded="${open}" title="Show who helped (green) and hurt (red) most">
      <td><span class="cs-chev" aria-hidden="true">▸</span><b>${c.label}</b></td>
      <td class="num"><b>${rawShown(c, me.raw)}</b><span class="cs-avg">avg ${avgShown}</span></td>
      <td class="num muted cs-lavg">${avgShown}</td>
      <td class="cs-bar" title="${signed(z, 2)} spreads from the league average"><span class="track"><span class="fill ${z >= 0 ? 'up' : 'down'}" style="width:${w}%"></span></span></td>
      <td class="num cs-rank ${rank <= 3 ? 'pos-good' : rank > n - 3 ? 'pos-bad' : ''}"><b>${ordinal(rank)}</b><span class="muted hide-sm"> / ${n}</span></td>
      <td class="cs-strip"><div class="strip">${teams.map(dot).join('')}</div></td>
    </tr>
    <tr class="cs-detail"${open ? '' : ' hidden'}><td colspan="6"><div class="cs-who">
      ${drivers.length || drag.length ? `${drivers.length ? `<div class="cs-grp">${who(drivers)}</div>` : ''}${drag.length ? `<div class="cs-grp">${who(drag)}</div>` : ''}` : '<span class="muted small">No one stands out</span>'}
    </div></td></tr>`;
  });
  const mine = tid === state.fxTeam;
  // (roto: under the team's real standing, rotoCardStanding, so said to be the roster's averages and not the standings)
  const what = isRoto() ? `top ${N} players' per-game averages, not the standings` : `top ${N}, against every team`;
  return `<div><h3 class="sub" style="margin-top:0">${isRoto() ? 'Roster by category' : 'By category'} <span class="muted small" title="Each team's ${N} best players by their value this season (injured reserve left out), as many as a lineup starts">${what}</span> ${infoBtn('strengths')}</h3>
    <div class="table-wrap"><table class="cs-table">
      <thead><tr><th>Cat</th><th class="num">Per player</th><th class="num cs-lavg">League avg</th><th class="cs-bar">Below · league avg · above</th><th class="num">Rank</th><th class="cs-strip"><span class="hide-sm">Every team (${mine ? 'you in orange' : state.fxTeam ? 'this one bigger, you in orange' : 'this one bigger'})</span><span class="show-sm-inline">All ${n} teams</span></th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div></div>`;
}

function slotBadge(slot) {
  const out = slot === 'IL' || slot === 'TAXI', pc = !out && slotColor(slot);
  const cls = out ? 'il' : `slot-${slot}${pc ? ` pc pc-${pc}` : ''}`;
  return `<span class="slot-label ${cls}">${slot === 'FLX' ? 'Flx' : slot === 'BN' ? 'Res' : slot === 'IL' ? 'IR' : slot === 'TAXI' ? 'Taxi' : slot}</span>`;
}

// A sortable column header. down: whether this column is currently sorted biggest-first
function sortTh(action, key, label, sort, { cls = 'num', tip = '', down, attrs = '', arrow = true } = {}) {
  const on = sort.key === key;
  return `<th class="sortable ${cls}${on ? ' sorted' : ''}" data-action="${action}" data-key="${key}"${attrs}${tip ? ` title="${tip}"` : ''} aria-sort="${on ? (down ? 'descending' : 'ascending') : 'none'}">${label}${on && arrow ? (down ? ' ↓' : ' ↑') : ''}</th>`;
}
// Clicking a header: the same column flips; a new one starts at firstDir
function nextSort(sort, key, firstDir) {
  if (sort.key === key) sort.dir *= -1;
  else { sort.key = key; sort.dir = firstDir; }
}
// A sortable table's rows in the column's order: by valueOf (asked once a row), dir 1 smallest first, -1 biggest first;
// an empty cell (null) always last, and ties in the order the rows came in
function sortRows(rows, valueOf, dir) {
  const vals = new Map(rows.map(r => [r, valueOf(r)]));
  return [...rows].sort((a, b) => {
    const x = vals.get(a), y = vals.get(b);
    return x == null || y == null ? (x == null) - (y == null) : (x < y ? -1 : x > y ? 1 : 0) * dir;
  });
}

// a player's per-game row of SPORT.tableCols, then his value (minutes whole, the rest to one place)
function statCells(p) {
  return `${SPORT.tableCols.map(([k, , m, a]) => `<td class="num">${a ? fmtPct(p[a] ? statVal(p, m) / p[a] : 0) : fmt(p[k] || 0, k === 'min' ? 0 : 1)}</td>`).join('')}<td class="num"><b>${fmtValue(value(p))}</b></td>`;
}

/* ---------- Standings ---------- */

function viewStandings() {
  const L = fxLeague();
  if (L && L.roto) return rotoStandingsCard(L);
  const rows = (L && L.standings) || [];
  const S = L ? seasonLineups(L) : null; // (the season's lineups and games: Categories won and Season totals)
  return `
  <div class="card">
    ${rows.length ? `<div class="table-wrap"><table class="st-table">
      <thead><tr><th class="num">#</th><th>Team</th><th class="num">W</th><th class="num">L</th><th class="num">T</th><th class="num">Win %</th><th class="num">GB</th>${rows.some(r => r.pf != null) ? '<th class="num">Pts for</th>' : ''}</tr></thead>
      <tbody>${rows.map(r => {
        const g = r.w + r.l + r.t;
        return `<tr${r.id === myTeamId() ? ' class="me-row"' : ''}><td class="num">${r.rank}</td><td><b>${teamLink(r.id, esc(r.name))}</b>${r.id === myTeamId() ? ' <span class="muted small">(you)</span>' : ''}</td>
          <td class="num">${r.w}</td><td class="num">${r.l}</td><td class="num">${r.t}</td><td class="num">${g ? fmt(((r.w + r.t / 2) / g) * 100, 0) + '%' : '—'}</td><td class="num">${r.gb ? fmt(r.gb, 1) : '—'}</td>${rows.some(x => x.pf != null) ? `<td class="num">${r.pf != null ? fmtFp(r.pf) : '—'}</td>` : ''}</tr>`;
      }).join('')}</tbody>
    </table></div>${waiverLine()}` : `<div class="empty"><strong>No standings yet</strong>${sourceName()} didn't return standings for this league.</div>`}
  </div>
  ${movesCard()}
  ${S && S.cw ? catsWonCard(rows, S.cw) : ''}
  ${L ? seasonTotalsCard(rows, S) : ''}`;
}

// ----- Moves this period: each team's adds, drops and trades this period (Standings, under the table) -----
// Team id -> [{ kind: 'add' | 'drop' | 'trade' (in) | 'away' (traded out), nba, name, from / to; a Sleeper waiver claim's
// bid; a draft pick traded, pick: { year, round, from: whose pick it was }; waiver budget traded, budget }]
// A player in a move: by his id on the league's site (fx.id), else his name: a Sleeper player with no NBA.com match from
// the daily file (slpNames: one dropped is on no roster), else the one the league's rosters give
function moveWho(L) {
  const fidNba = currentFidNba();
  const names = new Map(Object.values(L.rosters || {}).flat().map(x => [x.fid, x.name]));
  const slp = (L.source === 'sleeper' && NBA.slpNames) || {};
  return f => { const nba = fidNba(f), raw = nba && nbaById.get(nba); return { nba, name: raw ? raw.name : slp[f] || names.get(f) || 'A player' }; };
}
// Fantrax shares each period's rosters but no transaction log, so a move is a difference between the last period's
// rosters and this one's as they are now: on no roster before = added, on no roster now = dropped, on another team
// before = traded (on both teams). A player added and dropped in between isn't seen.
function periodMoves(L, weeks) {
  const cur = L.rosterPeriod;
  const now = cur && weeks && weeks.find(w => w.n === cur), before = now && weeks.find(w => w.n === cur - 1);
  if (!now || !before) return null;
  const who = moveWho(L);
  const out = {};
  const add = (tid, m) => (out[tid] = out[tid] || []).push(m);
  for (const [f, o] of now.owner) {
    const b = before.owner.get(f);
    if (!b) add(o.tid, { kind: 'add', ...who(f) });
    else if (b.tid !== o.tid) { add(o.tid, { kind: 'trade', from: b.tid, ...who(f) }); add(b.tid, { kind: 'away', to: o.tid, ...who(f) }); }
  }
  for (const [f, b] of before.owner) if (!now.owner.has(f)) add(b.tid, { kind: 'drop', ...who(f) });
  return out;
}
// Sleeper lists every transaction, by its week (transactions/<week>): the ones that went through (a failed waiver claim
// isn't a move), in that order. A trade gives each side what it got: players, draft picks and waiver budget (a player
// dropped to make room is a drop); a waiver claim keeps its bid; a commissioner's move counts as the team's.
// since: none from before it (Sleeper puts a dynasty league's whole offseason in week 1)
function sleeperMoves(L, txs, since = 0) {
  const who = moveWho(L);
  const out = {};
  const add = (tid, m) => (out[tid] = out[tid] || []).push(m);
  const done = (Array.isArray(txs) ? txs : []).filter(t => t && t.status === 'complete' && +t.status_updated >= since)
    .sort((a, b) => a.status_updated - b.status_updated);
  for (const t of done) {
    const adds = t.adds || {}, drops = t.drops || {};
    if (t.type === 'trade') {
      for (const [f, to] of Object.entries(adds)) {
        if (drops[f] == null) continue;
        const from = String(drops[f]);
        add(String(to), { kind: 'trade', from, ...who(f) });
        add(from, { kind: 'away', to: String(to), ...who(f) });
      }
      for (const k of t.draft_picks || []) {
        const pick = { year: +k.season, round: +k.round, from: String(k.roster_id) }, to = String(k.owner_id), from = String(k.previous_owner_id);
        add(to, { kind: 'trade', from, pick });
        add(from, { kind: 'away', to, pick });
      }
      for (const b of t.waiver_budget || []) {
        add(String(b.receiver), { kind: 'trade', from: String(b.sender), budget: +b.amount });
        add(String(b.sender), { kind: 'away', to: String(b.receiver), budget: +b.amount });
      }
      for (const [f, tid] of Object.entries(drops)) if (adds[f] == null) add(String(tid), { kind: 'drop', ...who(f) });
      continue;
    }
    const bid = t.type === 'waiver' ? +((t.settings || {}).waiver_bid) || 0 : 0;
    for (const [f, tid] of Object.entries(adds)) add(String(tid), { kind: 'add', ...who(f), ...(bid ? { bid } : {}) });
    for (const [f, tid] of Object.entries(drops)) add(String(tid), { kind: 'drop', ...who(f) });
  }
  return out;
}
// The period's moves: { n: the period, at: as of when, rosters: from the rosters (Fantrax), moves (null: none to show) }.
// Sleeper's: one request, for the week on now (sleeperWeekNow), counting from a week before it starts
function loadMoves(L) {
  if (L.source === 'sleeper') {
    const n = sleeperWeekNow(L.periods || []), p = (L.periods || []).find(x => x.n === n);
    if (!p) return Promise.resolve({ moves: null });
    const since = new Date(`${addDays(p.start, -7)}T00:00:00`).getTime();
    return slpGet(`league/${encodeURIComponent(L.id)}/transactions/${n}`).then(txs => ({ n, at: Date.now(), moves: sleeperMoves(L, txs, since) }));
  }
  return loadRosterWeeks(L).then(w => ({ n: L.rosterPeriod, at: (readLeagueCache()[L.id] || {}).at, rosters: true, moves: periodMoves(L, w || []) }));
}
const movesLoad = new WeakMap(); // league -> its moves (loadMoves), once read: a league read again (↻ Reload) reads them again
// This season only: a past season's last period says nothing now. On phones it rolls up even though it's the tab's
// first section with a heading (class "rolls", rollCards): Categories won stays the open one, as before
function movesCard() {
  const L = fxLeague();
  const slp = !!L && L.source === 'sleeper';
  if (!NBA || ui.season || seasonCtx || !L || !(slp || (hasLineupHistory(L) && L.rosterPeriod > 1))) return '';
  if (!movesLoad.has(L)) {
    movesLoad.set(L, null);
    loadMoves(L).catch(() => ({ moves: null })).then(r => movesLoad.set(L, r)).finally(() => { if (ui.tab === 'standings') render(); });
  }
  const got = movesLoad.get(L);
  const card = (sub, body) => `<div class="card rolls" style="margin-top:16px">
    <div class="card-head"><h2>Moves this period ${infoBtn(slp ? 'movesSlp' : 'moves')}</h2>${sub ? `<span class="muted small">${sub}</span>` : ''}</div>${body}</div>`;
  if (!got) return card('', loadingLine(slp ? "Loading Sleeper's transactions…" : "Loading last period's rosters…"));
  const { moves } = got;
  if (!moves) return '';
  const me = myTeamId();
  const order = { add: 0, trade: 1, away: 2, drop: 3 };
  const tids = Object.keys(moves).sort((a, b) => (b === me) - (a === me) || moves[b].length - moves[a].length);
  const SIGN = { add: '+', drop: '−' }, SAID = { add: 'added', drop: 'dropped', trade: 'traded for' }; // (a trade either way: ⇄)
  // what moved: a player (his card), a draft pick (named as on Trades) or waiver budget
  const what = (m, tid) => (m.pick ? `<span class="mv-what">${pickName(m.pick)} pick${m.pick.from !== (m.kind === 'away' ? tid : m.from) ? ` <span class="muted small">originally ${esc(fxTeamName(m.pick.from))}</span>` : ''}</span>`
    : m.budget != null ? `<span class="mv-what">$${fmt(m.budget, 0)} of waiver budget</span>`
    : m.nba ? inlinePlayer({ nbaId: m.nba, name: m.name }, playerBtn(m.nba, m.name))
    : m.name !== 'A player' ? inlinePlayer({ nbaId: null, name: m.name }, esc(m.name)) : esc(m.name)); // (no NBA team: his initials, no card)
  const other = m => (m.kind === 'trade' ? ` <span class="muted small">from ${esc(fxTeamName(m.from))}</span>` : m.kind === 'away' ? ` <span class="muted small">to ${esc(fxTeamName(m.to))}</span>`
    : m.bid ? ` <span class="muted small" title="Waiver bid">$${fmt(m.bid, 0)}</span>` : '');
  const move = (m, tid) => `<li class="mv mv-${m.kind}"><span class="mv-k" aria-hidden="true">${SIGN[m.kind] || '⇄'}</span>${what(m, tid)}${other(m)}<span class="sr-only">${SAID[m.kind] || 'traded away'}</span></li>`;
  const body = tids.length ? `<div class="mv-teams">${tids.map(tid => `<div class="mv-team${tid === me ? ' me' : ''}"><div class="mv-name">${teamLink(tid)}</div>
      <ul class="mv-list">${[...moves[tid]].sort((a, b) => order[a.kind] - order[b.kind]).map(m => move(m, tid)).join('')}</ul></div>`).join('')}</div>`
    : '<p class="muted small" style="margin:0">No moves yet this period.</p>';
  // the line: how many moves (each piece of a trade once), and yours
  const n = Object.values(moves).flat().filter(m => m.kind !== 'away').length;
  const mineM = moves[me] || [], cnt = k => mineM.filter(m => m.kind === k).length;
  const yours = [cnt('add') && `+${cnt('add')}`, cnt('trade') && `⇄${cnt('trade')}`, cnt('drop') && `−${cnt('drop')}`].filter(Boolean).join(' ');
  const sub = n ? `${yours ? `you ${yours} · ` : ''}${n} move${n === 1 ? '' : 's'}` : '';
  return card(sub, `${body}${got.at ? `<p class="muted small mv-when">Period ${got.n} · ${got.rosters ? 'rosters ' : ''}as of ${fmtTime(got.at, { weekday: 'short' })} · ↻ Reload in ⚙ for the latest</p>` : ''}`);
}

// ----- A fantasy team's card: its record and this week's opponent (the title), then its best players, its season week by
// week, its category strengths (teamStrengths) and how it was built. The whole roster is the Players tab's, from the link at
// its top (the owner's ask, Nov 27, 2026: a roster table here said what that tab says better)
let teamCardOpen = null; // the fantasy team whose card is showing
function showTeamCard(tid, keepScroll) {
  const html = teamCardHtml(tid);
  if (!html) return;
  teamCardOpen = tid;
  $('#detailBody').innerHTML = html;
  $('#detailTitle').innerHTML = teamCardTitle(tid);
  setCardOpen(null);
  setSportCardOpen(null);
  const d = $('#detailDialog');
  if (!d.open) d.showModal();
  if (!keepScroll) $('#detailBody').scrollTop = 0;
}
// Draw the card again once this season's weeks are in, if it's still the one showing and still waiting for them
function teamCardWait(L, tid) {
  loadCurSeason(L).finally(() => {
    const body = $('#detailBody'), d = $('#detailDialog');
    if (d && d.open && teamCardOpen === tid && body && body.querySelector && body.querySelector('[data-tc-wait]')) showTeamCard(tid, true);
  });
}
// the card's title: the team's name, (you) on your own, then its record, standing, points for and this week's opponent
// (as an NBA team's card)
function teamCardTitle(tid) {
  const L = fxLeague(), r = L && (L.standings || []).find(x => x.id === tid), opp = L && fxOpponentFor(weekStartAt(0), tid);
  const of = r && `${ordinal(r.rank || 0)} of ${fxPickable().length}`;
  // (a roto league: its points and standing, and no weekly opponent to name)
  const bio = (isRoto() ? [r && `<span class="dt-rec">${fmtRotoPts(r.pts)}</span> roto points · ${of}`]
    : [r && `<span class="dt-rec">${r.w}-${r.l}${r.t ? '-' + r.t : ''}</span> · ${of}${r.pf != null ? ` · ${fmtFp(r.pf)} points for` : ''}`,
      `<span class="dt-vs">${opp ? `This week vs <span class="dt-rec">${teamLink(opp.id)}</span>` : 'No matchup this week'}</span>`]).filter(Boolean).join(' · ');
  return `<span class="dt-name">${esc(fxTeamName(tid))}${tid === state.fxTeam ? ' <span class="muted small">(you)</span>' : ''}</span><span class="dt-bio">${bio}</span>`;
}

// Its best players, as tiles: photo, name, positions and team, and what he's worth (his value over the season, seasonTotal:
// a game or two can't top him; football: this week's projection). The rest are on the Players tab.
const TC_TOP = 4;
function teamTopHtml(tid) {
  const side = fxTeamSide(tid), football = isFootball(), week = matchDates(weekStartAt(0));
  const tot = new Map(side.players.map(p => [p.id, seasonTotal(nbaById.get(p.nbaId))]));
  const order = p => (football ? (gamesIn(p, week) ? footballPts(p, week) : -1) : tot.get(p.id).gp ? tot.get(p.id).v : -1e9);
  const top = sortDesc(side.players, order).slice(0, TC_TOP);
  if (!top.length) return '';
  const worth = p => (football ? (gamesIn(p, week) ? `<b>${fmt(footballPts(p, week), 1)}</b> proj` : '<span class="muted">Bye</span>')
    : tot.get(p.id).gp ? `<b>${fmtTotal(tot.get(p.id).v)}</b> ${totalLabel()} · ${tot.get(p.id).gp} GP` : '<span class="muted">No games yet</span>');
  const tile = p => `<div class="tc-star">${headshot(p, 40)}<div class="bmain">
      <div class="bname">${p.nbaId ? playerBtn(p.nbaId, p.name) : `<span class="pname">${esc(p.name)}</span>`}${injBadge(p.inj)}</div>
      <div class="pmeta">${[posTags(p.pos), p.team && teamBtn(p.team)].filter(Boolean).join(' · ')}</div>
      <div class="tc-worth"${football ? '' : ` title="${esc(seasonTotalTip())}"`}>${worth(p)}</div></div></div>`;
  return `<div><h3 class="sub" style="margin-top:0">${football ? 'Top projected this week' : 'Best players'} <span class="muted small">of ${side.players.length}</span></h3>
    <div class="tc-stars">${top.map(tile).join('')}</div></div>`;
}

// Its season so far, week by week: each finished regular-season week's result against its opponent (categories, or points)
// from the starters' box scores, then how it did against every team (the all-play record, as Best manager on Awards) and its
// luck, its record against that. Fantrax and Sleeper only: their weekly lineups say who started (hasLineupHistory).
const halves = n => fmt(n, 1).replace(/\.0$/, '');
function teamWeeksHtml(tid) {
  const L = fxLeague();
  if (!hasLineupHistory(L) || isRoto()) return '';
  const head = `<h3 class="sub" style="margin-top:0">Season so far ${infoBtn('awManager')}</h3>`;
  const C = curAwards[L.id];
  if (!C || C.loading) { teamCardWait(L, tid); return `<div data-tc-wait>${head}<p class="muted small" style="margin:0">Loading this season’s lineups and games…</p></div>`; }
  const L2 = curSeasonLeague(L);
  if (!L2) return '';
  const each = !isPoints() && (matchupScoring() === 'each' || !mostCatsWins(L.scoring));
  const A = viewingLeague(L2, state.fxTeam, () => allPlayRecords(L2, gameLogs.cur, each));
  const mine = A && A[tid];
  if (!mine || !mine.list.length) return '';
  const pts = isPoints(), list = [...mine.list].sort((x, y) => x.n - y.n);
  const res = x => (x.wa > x.wb ? 'W' : x.wa < x.wb ? 'L' : 'T');
  const score = x => (pts ? `${fmtFp(x.theirs + x.margin)}-${fmtFp(x.theirs)}` : `${halves(x.wa)}-${halves(x.wb)}`);
  const chip = x => `<span class="tc-wk ${{ W: 'won', L: 'lost', T: 'tied' }[res(x)]}" title="${esc(`Week ${x.n} vs ${fxTeamName(x.opp)}: ${score(x)}. Against everyone: beat ${halves(x.beat)} of ${x.of}`)}"><span class="tc-wk-n">${x.n}</span><b>${res(x)}</b><span class="tc-wk-s">${score(x)}</span></span>`;
  // the streak it's on (two or more), from the latest week back
  const last = res(list[list.length - 1]);
  let k = list.length - 1;
  while (k > 0 && res(list[k - 1]) === last) k--;
  const run = list.length - k;
  const streak = run >= 2 && last !== 'T' ? ` · ${last === 'W' ? 'won' : 'lost'} ${run} in a row` : '';
  // against everyone: teams beaten of teams faced, and its luck: wins over the all-play's expected (Best manager's)
  const beat = sum(list.map(x => x.beat)), faced = sum(list.map(x => x.of));
  const r = slpEstimated(L) ? { w: list.filter(x => x.res === 1).length, t: list.filter(x => x.res === 0.5).length } : standingOf(tid);
  const luck = r ? r.w + (r.t || 0) / 2 - mine.exp : null, unit = each ? 'categories' : 'wins';
  // (only a lucky or unlucky one: the owner's ask, Nov 27, 2026)
  const luckTxt = luck == null || Math.abs(luck) < 0.5 ? '' : ` · <b class="${luck > 0 ? 'pos-good' : 'pos-bad'}">${signed(luck, 1)}</b> ${unit} over its all-play: ${luck > 0 ? 'lucky' : 'unlucky'}`;
  return `<div>${head}
    <div class="tc-weeks">${list.map(chip).join('')}</div>
    <p class="muted small tc-allplay">Against every team each week: <b>${halves(beat)}-${halves(faced - beat)}</b> (${Math.round(mine.pct * 100)}%)${luckTxt}${streak}</p></div>`;
}

// How it was built: its players by how they got there (cardHow, the player card's line: keepers, the draft, pickups, trades;
// then who it dropped, teamDropped),
// a row a way in: the player card's badge (HOW_BADGE) and how many, their photos overlapped, best first, then their names (the
// owner's ask, Nov 27, 2026); then the pickup and the draft pick that have done the most for it this season (Awards' counting:
// a pickup's starts, a pick's games until he was dropped; players since gone too)
const TC_HOW = [['keep', 'Keeper'], ['draft', 'Drafted'], ['pickup', 'Pickup'], ['trade', 'Trade'], ['drop', 'Dropped']];
// Who it dropped this season: a player it started at least once (in its lineup a week; one only ever on its bench isn't
// counted: the owner's ask, Dec 2, 2026), no longer on it, whose last stint there ended on nobody's roster (another
// team's: traded away). weeks: this season's weekly rosters; now each player's team on today's rosters. [{ fid, when }]
function teamDropped(L, weeks, tid) {
  if (!weeks || !weeks.length) return [];
  const now = new Map(Object.entries(L.rosters || {}).flatMap(([t, r]) => r.map(x => [x.fid, t])));
  const started = new Set(weeks.flatMap(w => [...w.owner].filter(([, o]) => o.tid === tid && o.on).map(([f]) => f)));
  const out = [];
  for (const f of started) {
    if (now.get(f) === tid) continue;
    let k = weeks.length - 1;
    while ((weeks[k].owner.get(f) || {}).tid !== tid) k--;
    const next = k + 1 < weeks.length ? (weeks[k + 1].owner.get(f) || {}).tid : now.get(f);
    if (!next) out.push({ fid: f, when: k + 1 < weeks.length ? rosterWeekLabel(L, weeks[k + 1]) : 'this week' });
  }
  return out;
}
const TC_FACES = 6; // photos a row, then "+2"
// a row (the landing page's preview draws its own with it): g its group, faces each player's photo (HTML), names theirs, as drawn
function tcHowRow(g, faces, names) {
  const label = TC_HOW.find(x => x[0] === g)[1], tone = HOW_BADGE.find(b => b[1] === label)[2];
  const more = faces.length > TC_FACES ? `<span class="tc-more">+${faces.length - TC_FACES}</span>` : '';
  return `<div class="tc-how"><span class="tc-how-k"><span class="badge ${tone}">${label}</span> <b>${faces.length}</b></span>`
    + `<span class="tc-faces">${faces.slice(0, TC_FACES).join('')}${more}</span><span class="tc-how-v">${names}</span></div>`;
}
function teamBuildHtml(tid) {
  const L = fxLeague(), C = hasLineupHistory(L) ? curAwards[L.id] : null;
  const head = '<h3 class="sub" style="margin-top:0">How it was built</h3>';
  if (hasLineupHistory(L) && (!C || C.loading)) { teamCardWait(L, tid); return `<div data-tc-wait>${head}<p class="muted small" style="margin:0">Loading this season’s lineups…</p></div>`; }
  const groups = { keep: [], draft: [], pickup: [], trade: [], drop: [] };
  for (const x of (L.rosters || {})[tid] || []) {
    const raw = x.nba && nbaById.get(x.nba);
    if (!raw) continue;
    const out = {}, how = cardHow(L, raw, tid, x.fid, out);
    const g = /^Keeper/.test(how) ? 'keep' : /^(Drafted|On the team since)/.test(how) ? 'draft' : /^Traded/.test(how) ? 'trade' : /^(Pickup|Added after)/.test(how) ? 'pickup' : null;
    if (g) groups[g].push({ raw, from: out.from });
  }
  if (C && C.weeks) for (const d of teamDropped(L, C.weeks, tid)) {
    const raw = nbaById.get(C.fidNba(d.fid));
    if (raw) groups.drop.push({ raw, when: d.when });
  }
  const worth = x => { const t = seasonTotal(x.raw); return t.gp ? t.v : -1e9; };
  const name = ({ raw }) => playerBtn(raw.id, raw.name, esc(nameShown(raw.name, raw.id, 'last')));
  const rows = TC_HOW.filter(([g]) => groups[g].length).map(([g]) => {
    const list = sortDesc(groups[g], worth);
    const names = list.map((x, i) => {
      const c = i < list.length - 1 ? ',' : ''; // (kept with the name before it: a comma never starts a line)
      return g === 'trade' && x.from ? `${name(x)} <span class="muted small">from <span class="tc-nw">${teamLink(x.from)}${c}</span></span>`
        : g === 'drop' ? `${name(x)} <span class="muted small tc-nw">${esc(x.when)}${c}</span>` : `<span class="tc-nw">${name(x)}${c}</span>`;
    }).join(' ');
    return tcHowRow(g, list.map(x => headshot({ nbaId: x.raw.id, name: x.raw.name }, 28)), names);
  });
  if (!rows.length) return '';
  const L2 = C && curSeasonLeague(L), best = [];
  if (L2) {
    viewingLeague(L2, state.fxTeam, () => {
      const top = list => (list && list.length ? list.reduce((a, b) => (b.v > a.v ? b : a)) : null);
      const d = draftData(), pk = top((pickupImpact(L2, gameLogs.cur) || {})[tid]);
      const dr = top(d && d.graded ? (draftImpact(L2, gameLogs.cur, d.picks) || {})[tid] : null);
      if (pk && pk.v > 0 && pk.nba) best.push(`Best pickup: ${playerBtn(pk.nba, pk.name)} <b>${fmtAmount(pk.v)}</b> in his starts`);
      if (dr && dr.v > 0 && dr.nba) best.push(`Best pick: ${playerBtn(dr.nba, dr.name)} <span class="muted">round ${dr.round}</span> <b>${fmtAmount(dr.v)}</b>`);
    });
  }
  return `<div>${head}${rows.join('')}${best.length ? `<p class="small tc-best">${best.join('<span class="tc-sep"> · </span>')}</p>` : ''}</div>`;
}

function teamCardHtml(tid) {
  const L = fxLeague();
  if (!L || !fxPickable().some(t => t.id === tid)) return '';
  const me = tid === state.fxTeam;
  // the whole roster on the Players tab first, then Plan Ahead side by side (the owner's ask, Nov 27, 2026: the link near the top)
  const compare = !me && state.fxTeam && !isRoto() ? `<button type="button" class="btn sm" data-action="team-compare" data-team="${esc(tid)}">Compare on Matchups</button>` : '';
  const links = `<div class="tc-links"><button type="button" class="link-btn" data-action="fantasy-team-players" data-team="${esc(tid)}">See ${me ? 'your team' : esc(fxTeamName(tid))} on the Players tab</button>${compare}</div>`;
  const cats = isFootball() ? '' : `${isRoto() ? rotoCardStanding(tid) : ''}${teamStrengths(tid)}`;
  // (each part 16 px below the one before: .tc-body)
  return `<div class="tc-body">${links}${teamTopHtml(tid)}${teamWeeksHtml(tid)}${cats}${teamBuildHtml(tid)}</div>`;
}

// ----- Season totals: what each team's starters actually produced -----
// Fantrax returns every lineup period's rosters. A player's games count for a team only in periods he
// was ACTIVE there, using this season's box scores (data/boxscores.json, loaded when Standings opens).
const seasonTot = {}; // league id -> { state: 'loading' | 'ready' | 'error', teams, msg }
keep('box league', id => dropKept(seasonTot, id));

function rosterPeriodsOf(L) {
  if (L.rosterPeriods && L.rosterPeriods.length) return L.rosterPeriods.map(([n, start, end]) => ({ n, start, end }));
  return (L.periods || []).map(p => ({ n: p.n, start: p.lock, end: p.endAt })); // weekly leagues lock by scoring period
}
// a game day belongs to a period from its first day; the last day only if the period runs into the night
const periodHas = (p, d) => d >= p.start.slice(0, 10) && (d < p.end.slice(0, 10) || (d === p.end.slice(0, 10) && +p.end.slice(11, 13) >= 21));

// This season's Season totals and Awards: the shared weekly rosters (Fantrax ids) mapped to NBA players
const currentFidNba = () => { const m = new Map(NBA.players.filter(r => r.fx).map(r => [r.fx.id, r.id])); return f => m.get(f) || null; };
async function buildSeasonTotals(L) {
  const [weeks, G] = await Promise.all([loadRosterWeeks(L), loadGameLog('cur')]);
  if (!weeks || !G) return { teams: {}, cw: null };
  const LL = { ...L, weeks, fidNba: currentFidNba() };
  return { teams: pastSeasonTotals(LL, G), LL, G }; // (Categories won is counted when drawn: seasonLineups)
}

// The Standings tab's season so far, for Categories won and Season totals: { teams, cw } once its lineups and games are in
// (teams: pastSeasonTotals; cw: catsWonRecords, null in a points league or before a week is over), else { msg } meanwhile.
// A past season: its weekly lineups and its saved game log; this season: the weekly lineups and box scores, loaded once
function seasonLineups(L) {
  if (!hasLineupHistory(L)) return { msg: `Season totals need every day's lineups, which the site reads from Fantrax and Sleeper only for now, not ${sourceName(L)}.` };
  if (seasonCtx) {
    if (!L.weeks) return { msg: `${sourceName(L)} didn't return this season's weekly rosters.` };
    if (!L.season || !(L.season in gameLogs)) {
      if (L.season) loadGameLog(L.season).then(() => { if (ui.tab === 'standings' && ui.season) render(); });
      return { msg: L.season ? `${loaderMark('sm')}Loading the season’s games…` : `No ${SPORT.name} game logs are saved for this season.` };
    }
    const G = gameLogs[L.season];
    if (!G) return { msg: `No ${SPORT.name} game logs are saved for this season (the site has 2016-17 on).` };
    return { teams: pastSeasonTotals(L, G), cw: catsWonRecords(L, G) };
  }
  const id = L.id, S = seasonTot[id];
  if (!S) {
    seasonTot[id] = { state: 'loading' };
    buildSeasonTotals(L).then(t => { seasonTot[id] = { state: 'ready', ...t }; })
      .catch(e => { seasonTot[id] = { state: 'error', msg: e.message }; })
      .finally(() => { if (ui.tab === 'standings' && !ui.season) render(); });
  }
  if (!S || S.state === 'loading') return { msg: `${loaderMark('sm')}Loading every lineup from Fantrax…` };
  if (S.state === 'error') return { msg: `Couldn't load season totals (${esc(S.msg)}).` };
  // (counted here, with the league on the page: its categories, and the weeks over by now)
  if (!('cw' in S)) S.cw = catsWonRecords(S.LL, S.G);
  return S;
}

// ----- Categories won: each team's categories won, lost and tied against its opponents, in all and one by one -----
// Every finished regular-season matchup, counted from the week's real lineups and box scores as the Recap counts a final
// (weekScore). Team id -> { w, l, t, weeks, by: [{ w, l, t }] in scoreCats' order }, or null: a points league, or no week
// over yet. L: with its weekly lineups (weeks) and fidNba, as pastSeasonTotals takes it
function catsWonRecords(L, G) {
  if (isPoints() || isFootball() || !L || !L.weeks || !G) return null;
  const cats = scoreCats(), out = {};
  for (const p of (L.periods || []).filter(x => (!L.playoffPeriod || x.n < L.playoffPeriod) && periodOver(x))) {
    const pairs = ((L.matchups || {})[String(p.n)] || []).filter(m => m.length === 2);
    // the lineup periods that start within it (the week, or each of its days in a daily league), as benchSwaps finds them
    const rps = L.weeks.filter(w => fxTime(w.start) >= fxTime(p.lock) && fxTime(w.start) < fxTime(p.endAt));
    if (!pairs.length || !rps.length) continue;
    const tot = pastSeasonTotals({ ...L, weeks: rps }, G);
    for (const [a, b] of pairs) {
      const sc = weekScore((tot[a] || {}).s || {}, (tot[b] || {}).s || {});
      for (const [tid, sign] of [[a, 1], [b, -1]]) {
        const R = out[tid] = out[tid] || { w: 0, l: 0, t: 0, weeks: 0, by: cats.map(() => ({ w: 0, l: 0, t: 0 })) };
        R.weeks++;
        sc.lead.forEach((x, i) => { const k = x * sign > 0 ? 'w' : x * sign < 0 ? 'l' : 't'; R[k]++; R.by[i][k]++; });
      }
    }
  }
  return Object.keys(out).length ? out : null;
}

// The card: categories won, lost and tied and the share won, then each category's weeks won-lost (-tied), shaded by how
// often the team takes it; standings order until a column is picked (ui.cwSort, as Season totals)
function catsWonCard(standings, cw) {
  const cats = scoreCats();
  const order = standings.length ? standings.map(r => r.id) : fxPickable().map(t => t.id);
  const list = order.filter(tid => cw[tid]).map(tid => ({ tid, R: cw[tid] }));
  if (!list.length) return '';
  const share = x => (x.w + x.l + x.t ? (x.w + x.t / 2) / (x.w + x.l + x.t) : 0);
  const rec = x => `${x.w}-${x.l}${x.t ? '-' + x.t : ''}`;
  const ties = list.some(x => x.R.t);
  const so = ui.cwSort;
  if (so.key != null && !['team', 'w', 'l', 't', 'pct'].includes(so.key) && !cats[so.key]) so.key = null;
  if (so.key === 't' && !ties) so.key = null;
  const sortVal = x => (so.key === 'team' ? (fxTeamName(x.tid) || '').toLowerCase() : so.key === 'w' ? x.R.w : so.key === 'l' ? -x.R.l
    : so.key === 't' ? x.R.t : so.key === 'pct' ? share(x.R) : share(x.R.by[so.key]));
  const rows = so.key != null ? sortRows(list, sortVal, -so.dir) : [...list];
  const th = (key, label, cls = 'num', tip = '') => sortTh('cw-sort', key, label, so, { cls, tip, down: so.dir > 0 });
  const weeks = Math.max(...list.map(x => x.R.weeks));
  return `<div class="card" style="margin-top:16px">
    <div class="card-head"><h2>Categories won ${infoBtn('catsWon')}</h2><span class="muted small">${weeks} week${weeks === 1 ? '' : 's'}, against each week's opponent</span></div>
    <div class="table-wrap"><table class="cats-won">
      <thead><tr>${th('team', 'Team', '')}${th('w', 'W', 'num', 'Categories won')}${th('l', 'L', 'num', 'Categories lost')}${ties ? th('t', 'T', 'num', 'Categories tied') : ''}${th('pct', 'Win %', 'num', 'Share of categories won, a tie counting half')}${cats.map((c, i) => th(i, c.label, 'num', `Weeks won-lost in ${c.label}`)).join('')}</tr></thead>
      <tbody>${rows.map(x => `<tr${x.tid === myTeamId() ? ' class="me-row"' : ''}><td><b>${teamLink(x.tid, esc(fxTeamName(x.tid) || ''))}</b></td>
        <td class="num"><b>${x.R.w}</b></td><td class="num">${x.R.l}</td>${ties ? `<td class="num">${x.R.t}</td>` : ''}<td class="num">${fmt(share(x.R) * 100, 0)}%</td>
        ${cats.map((c, i) => { const b = x.R.by[i]; return `<td class="num" style="${shadeProb(share(b))}" title="${c.label}: won ${b.w}, lost ${b.l}${b.t ? `, tied ${b.t}` : ''} of ${x.R.weeks} week${x.R.weeks === 1 ? '' : 's'}">${rec(b)}</td>`; }).join('')}</tr>`).join('')}</tbody>
    </table></div>
  </div>`;
}

// A season's totals: every game each starter played in a week he was in the lineup, from the weekly
// rosters (kept on this device) and that season's game log (archived, or this season's box scores)
function pastSeasonTotals(L, G) {
  const teams = {};
  for (const w of L.weeks) {
    const wd = periodDays(G, w);
    for (const [f, o] of w.owner) {
      if (!o.on) continue;
      const T = teams[o.tid] = teams[o.tid] || { gp: 0, s: {} };
      const nba = L.fidNba(f);
      // one-game leagues: only the game that counted
      for (const r of countedRows(L, G, w, f, ((nba && G.players.get(nba)) || []).filter(r => wd.has(r[0])))) {
        T.gp++;
        for (const [k, v] of Object.entries(gameLine(G, r))) T.s[k] = (T.s[k] || 0) + v;
      }
    }
  }
  return teams;
}

// S: seasonLineups' answer (its message while the lineups and games aren't in)
function seasonTotalsCard(standings, S) {
  // Sleeper basketball: its lineups can't give Lock-In's real scores (slpWeekPts, sleeper.js), so these are estimates and
  // its fantasy points are the standings' Pts for, Sleeper's own
  const est = slpEstimated(fxLeague());
  const head = `<div class="card-head"><h2>Season totals ${infoBtn(est ? 'slpScores' : 'totals')}</h2><span class="muted small">${est ? "estimated from each week's final lineups" : `from each ${leagueLineupMode(fxLeague()) === 'daily' && !isFootball() ? "day's" : "week's"} starting lineups`}</span></div>`;
  if (S.msg) return `<div class="card" style="margin-top:16px">${head}<p class="muted small" style="margin:0">${S.msg}</p></div>`;
  const teams = S.teams;

  // totals of any scored stat, derived ones included
  const tot = (T, k) => (DERIVED[k] ? sum(Object.entries(DERIVED[k]).map(([b, c]) => (T.s[b] || 0) * c)) : T.s[k] || 0);
  const sc = leaguePoints();
  const cols = sc
    ? [...inCatOrder(Object.keys(STAT_LABEL).filter(k => sc[k])).map(k => ({ label: STAT_LABEL[k], neg: sc[k] < 0, val: T => tot(T, k), fmt: v => fmt(v, 0) })),
      ...(est ? [] : [{ label: 'FP', val: T => sum(Object.entries(sc).map(([k, v]) => tot(T, k) * v)), fmt: v => fmtFp(v) }])]
    : scoreCats().map(c => ({ label: c.label, neg: c.neg,
      val: c.pct ? (T => (tot(T, c.att) ? tot(T, c.made) / tot(T, c.att) : 0)) : T => tot(T, c.key),
      fmt: c.pct ? fmtPct : v => fmt(v, c.dec ? 1 : 0) }));
  const order = standings.length ? standings.map(r => r.id) : fxPickable().map(t => t.id);
  const list = order.map(tid => ({ tid, T: teams[tid] || { gp: 0, s: {} } }));
  const stats = cols.map(c => {
    const vals = list.map(x => c.val(x.T));
    const m = sum(vals) / vals.length;
    const sd = Math.sqrt(sum(vals.map(v => (v - m) ** 2)) / vals.length) || 1e-9;
    return { vals, z: v => (c.neg ? -1 : 1) * (v - m) / sd, rank: v => 1 + vals.filter(x => (c.neg ? x < v : x > v)).length };
  });
  const avgRank = i => sum(stats.map(st => st.rank(st.vals[i]))) / cols.length;
  // sort by any column: best first (clicking again flips it); standings order until a column is picked, or when the one
  // picked isn't in this league's table (picked in a league with more columns: a 9-category one, then a points one)
  const so = ui.totSort;
  if (so.key != null && !['team', 'gp', 'rank'].includes(so.key) && !cols[so.key]) so.key = null;
  const sortVal = i => (so.key === 'team' ? (fxTeamName(list[i].tid) || '').toLowerCase() : so.key === 'gp' ? list[i].T.gp
    : so.key === 'rank' ? -avgRank(i) : (cols[so.key].neg ? -1 : 1) * stats[so.key].vals[i]);
  const idx = so.key != null ? sortRows(list.map((x, i) => i), sortVal, -so.dir) : list.map((x, i) => i);
  const th = (key, label, cls = 'num', tip = '') => sortTh('tot-sort', key, label, so, { cls, tip, down: so.dir > 0 });
  return `<div class="card" style="margin-top:16px">
    ${head}
    <div class="table-wrap"><table class="season-tot">
      <thead><tr>${th('team', 'Team', '')}${th('gp', 'Player games', 'num', 'Games played by the players in each starting lineup, added up')}${cols.map((c, j) => th(j, c.label)).join('')}${sc ? '' : th('rank', 'Avg rank', 'num', 'Average rank across the categories')}</tr></thead>
      <tbody>${idx.map(i => { const x = list[i]; return `<tr${x.tid === myTeamId() ? ' class="me-row"' : ''}><td><b>${teamLink(x.tid, esc(fxTeamName(x.tid) || ''))}</b></td><td class="num muted">${x.T.gp}</td>
        ${cols.map((c, j) => { const v = stats[j].vals[i]; return `<td class="num" style="${shade(stats[j].z(v))}" title="${c.label}: ${ordinal(stats[j].rank(v))} of ${list.length}">${c.fmt(v)}</td>`; }).join('')}
        ${sc ? '' : `<td class="num"><b>${fmt(avgRank(i), 1)}</b></td>`}</tr>`; }).join('')}</tbody>
    </table></div>
  </div>`;
}

export {
  DRAFT_MODE_KEY,
  ordinal,
  teamRaw,
  fmtRaw,
  rawShown,
  teamStrengths,
  slotBadge,
  sortTh,
  nextSort,
  sortRows,
  statCells,
  viewStandings,
  moveWho,
  periodMoves,
  sleeperMoves,
  loadMoves,
  movesLoad,
  movesCard,
  teamCardOpen,
  showTeamCard,
  teamCardWait,
  teamCardTitle,
  TC_TOP,
  teamTopHtml,
  halves,
  teamWeeksHtml,
  TC_HOW,
  teamDropped,
  TC_FACES,
  tcHowRow,
  teamBuildHtml,
  teamCardHtml,
  seasonTot,
  rosterPeriodsOf,
  periodHas,
  currentFidNba,
  buildSeasonTotals,
  seasonLineups,
  catsWonRecords,
  catsWonCard,
  pastSeasonTotals,
  seasonTotalsCard,
};
// tests/harness.js writes module bindings through this (the page itself never calls it)
export function __set(n, v) { switch (n) { case 'teamCardOpen': teamCardOpen = v; break; default: throw new Error('cannot set ' + n); } }
