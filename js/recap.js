// League Layer: the weekly recap: every matchup's result and the week's standouts, to share with the league.
// js/*.js are ES modules, loaded by index.html; each imports what it uses (the order no longer matters).
'use strict';

import { infoBtn } from './info.js?v=__BUILD__';
import { SPORT, TEAM_COLORS, gamesTag, isFootball, isGoalie, isHockey, notHisCat } from './sports.js?v=__BUILD__';
import { $, IMG, dropKept, esc, fmt, fmtFp, fmtPct, fmtValue, headshot, hsPx, isPoints, keep, lineCats, loadingCard, nameShown, playerBtn, playerPhoto, posTags, scoreCats, segBtns, sortDesc, stepper, sum, teamLink, teamLogo, teamTint, ui } from './core.js?v=__BUILD__';
import { NBA, addDays, basisNow, fmtMonthDay, nbaById, nbaStats, perGame, periodOver, playerFromRaw, vsOn } from './nba.js?v=__BUILD__';
import { fxLeague, fxTeamName, myTeamId, sourceName } from './fantrax.js?v=__BUILD__';
import { hasWeekLineups } from './espn.js?v=__BUILD__';
import { isOneGame } from './sleeper.js?v=__BUILD__';
import { footballWords } from './football.js?v=__BUILD__';
import { fxTime, render } from './render.js?v=__BUILD__';
import { benchSwaps, countedRows, gameLine, periodDays, startersMissed, weekEstimated, weekScore } from './history.js?v=__BUILD__';
import { BOX, loadBoxes } from './boxscores.js?v=__BUILD__';
import { currentFidNba, ordinal } from './views.js?v=__BUILD__';
import { flagImg, lineFp, lineStat, lineValue, statLine } from './players.js?v=__BUILD__';
import { pastWeeksOf } from './matchups.js?v=__BUILD__';
import { isBelowZero, shareBtn, shareCanvas, topGamesCanvas } from './share.js?v=__BUILD__';
import { fillWeekFromEspn } from './live.js?v=__BUILD__';

// ----- Weekly recap -----
// A finished week across the whole league, counted from the week's real lineups and box scores as How week N ended
// counts one matchup: every final, then the standouts. Fantrax, Sleeper and ESPN basketball leagues (hasWeekLineups);
// in Sleeper's one-game weeks a starter's week is the game that counted, so Best period is the best such game.
const recaps = new Map(); // "league|period" -> recap, or null when the week's lineups aren't there
keep('box league', id => dropKept(recaps, id));

// weeks whose games are all played (a Fantrax week ends officially when the next locks, a day after its last games)
const finishedPeriods = L => (L.periods || []).filter(p => periodOver(p) && ((L.matchups || {})[String(p.n)] || []).length);

// A game's or a week's full line in the league's own categories (a week per game; shooting as makes/attempts, a
// week's with its %), minutes first
function fullLine(s, perGame) {
  if (isFootball()) { const w = footballWords(s, perGame ? s.gp1 || 1 : 1); return w.length ? w : ['played, no stats']; }
  return lineTiles(s, perGame).map(t => (t.made != null ? `${t.made} ${t.k.replace('%', '')}${perGame && t.att ? ` (${fmtPct(t.pct)})` : ''}` : `${t.v} ${t.k}`));
}
// The same line as numbers and their labels (the share pictures' tiles): { v, k }, a percentage also { made: makes/attempts,
// att, pct }; a points league's shooting pair one { v: "5/12", k: "FG" } (lineCats); null in football (its lines are words)
function lineTiles(s, perGame) {
  if (isFootball()) return null;
  const g = perGame ? s.gp1 || 1 : 1, v = (k, d) => fmt(lineStat(s, k) / g, perGame ? 1 : d);
  const out = [{ v: v('min', 0), k: 'MIN' }];
  const goalie = isHockey() && !!(s.sa || s.gs); // hockey: a skater's line or a goalie's, not both
  for (const c of lineCats()) {
    if (c.fp || notHisCat(c, goalie)) continue;
    if (c.shot) out.push({ v: `${v(c.made, 0)}/${v(c.att, 0)}`, k: c.label });
    else if (c.rate) out.push({ v: fmt(s[c.att] ? (s[c.made] || 0) / s[c.att] : 0, 2), k: c.label });
    else if (c.pct) {
      const m = s[c.made] || 0, a = s[c.att] || 0;
      out.push({ v: a ? (m / a).toFixed(3).replace(/^0/, '') : '—', k: c.label, made: `${fmt(m / g, perGame ? 1 : 0)}/${fmt(a / g, perGame ? 1 : 0)}`, att: a, pct: a ? m / a : 0 });
    } else out.push({ v: v(c.key, 0), k: c.label });
  }
  return out;
}

// what a standout's card shows of his line (the tab's, the picture's), kept short (the owner's ask, Nov 2026): not his
// minutes, and a week's percentages without makes/attempts a game (a game's keep theirs: "17/30")
const cardTiles = (tiles, per) => tiles.filter(t => t.k !== 'MIN').map(t => (per && t.made ? { ...t, made: '' } : t));

function buildRecap(L, P, period) {
  const pairs = L.matchups[String(period.n)].filter(m => m.length === 2);
  const R = benchSwaps({ ...L, fidNba: currentFidNba() }, P.G, P.weeks, period, pairs.flat());
  if (!R) return null;
  const by = new Map(R.map(x => [x.tid, x]));
  const outcome = sc => Math.sign(Math.round((sc.me - sc.opp) * 10));
  // Sleeper basketball: the winners are Sleeper's own, and a week whose real scores the site hasn't seen is estimated
  // from its final lineups (benchSwaps): its scores marked, and nothing that hangs on a close score told
  const est = weekEstimated(R);
  // the finals, winner first
  const games = pairs.map(([a, b]) => {
    let sc = weekScore(by.get(a).tot, by.get(b).tot);
    const res = by.get(a).res;
    if (res ? res === 'L' : outcome(sc) < 0) { [a, b] = [b, a]; sc = weekScore(by.get(a).tot, by.get(b).tot); }
    return { a, b, sc: est ? { ...sc, est: true } : sc, margin: sc.me - sc.opp, won: res ? res !== 'T' : !!outcome(sc) };
  });
  const order = [...games].sort((x, y) => y.margin - x.margin);
  // every starter's week and every game he started, valued as Performances values them
  const weeks = [], single = [];
  for (const S of R) for (const x of S.starters) if (x.line.gp1) weeks.push({ ...x, tid: S.tid, v: lineValue(x.line) });
  const rps = P.weeks.filter(w => fxTime(w.start) >= fxTime(period.lock) && fxTime(w.start) < fxTime(period.endAt));
  for (const rp of rps) {
    const days = periodDays(P.G, rp);
    for (const [f, o] of rp.owner) {
      if (!o.on || !by.has(o.tid)) continue;
      const nba = currentFidNba()(f), raw = nba && nbaById.get(nba);
      for (const r of countedRows(L, P.G, rp, f, ((raw && P.G.players.get(nba)) || []).filter(r => days.has(r[0])))) {
        const line = gameLine(P.G, r);
        // (the day and his NBA team that day: the Top games view's date, opponent and colors)
        single.push({ p: playerFromRaw(raw), tid: o.tid, line, v: lineValue(line), date: addDays(P.G.start, r[0]), team: P.G.teams[r[1]] });
      }
    }
  }
  const best = (list, f) => list.reduce((a, b) => (!a || f(b) > f(a) ? b : a), null);
  // the bench swap that would have changed a result the most
  let regret = null;
  for (const g of games) {
    for (const [S, O] of [[by.get(g.a), by.get(g.b)], [by.get(g.b), by.get(g.a)]]) {
      const base = weekScore(S.tot, O.tot);
      for (const w of S.swaps) {
        const sc = weekScore(w.tot, O.tot), up = outcome(sc) - outcome(base);
        const gain = (sc.me - sc.opp) - (base.me - base.opp);
        if (up > 0 && (!regret || up > regret.up || (up === regret.up && gain > regret.gain))) regret = { tid: S.tid, w, sc, up, gain };
      }
    }
  }
  // each team's week against every other team's
  const allPlay = R.map(S => {
    const rec = R.filter(O => O !== S).map(O => outcome(weekScore(S.tot, O.tot)));
    return { tid: S.tid, w: rec.filter(x => x > 0).length, l: rec.filter(x => x < 0).length, t: rec.filter(x => !x).length };
  });
  // the week's top and bottom teams, crowned and pooped in the results: points leagues by score, category leagues by the
  // all-play record (the week against every other team's); a tie marks each. { top, bottom: [tid], score/rec: tid -> }
  let rank = null;
  if (R.length > 2) {
    const val = new Map(isPoints() ? R.map(S => [S.tid, lineFp(S.tot)]) : allPlay.map(a => [a.tid, a.w + a.t / 2]));
    const hi = Math.max(...val.values()), lo = Math.min(...val.values()), at = v => [...val].filter(([, x]) => Math.abs(x - v) < 1e-9).map(([t]) => t);
    if (hi > lo) rank = { top: at(hi), bottom: at(lo), score: Object.fromEntries(val), rec: Object.fromEntries(allPlay.map(a => [a.tid, a])) };
  }
  // the starters who missed the most of their NBA team's games while in a starting lineup that week
  const missedBy = Object.entries(startersMissed({ ...L, weeks: rps, fidNba: currentFidNba() }, P.G) || {}).flatMap(([tid, ps]) => ps.filter(x => x.games).map(x => ({ ...x, tid })));
  const most = Math.max(0, ...missedBy.map(x => x.games));
  // Points leagues: every team's score, ranked, for the luck of the draw: the best score that lost, the worst that won
  // (each only when it was on the wrong side of the league's middle), and the starter who carried his team (the biggest
  // share of its points). (The closest final is the Fantasy teams view's Closest win, any margin: nearest)
  let pointsBits = {};
  if (isPoints() && R.length > 2) {
    const score = new Map(R.map(S => [S.tid, lineFp(S.tot)]));
    const sorted = [...score.values()].sort((a, b) => b - a), place = v => sorted.findIndex(x => x <= v + 1e-9) + 1;
    const mid = R.length / 2, decided = games.filter(g => g.margin > 0);
    const lost = best(decided, g => g.sc.opp), won = best(decided, g => -g.sc.me);
    const carry = best(weeks.map(x => ({ ...x, share: lineFp(x.line) / score.get(x.tid) })).filter(x => score.get(x.tid) > 0), x => x.share);
    const unlucky = lost && place(lost.sc.opp) <= mid ? { ...lost, place: place(lost.sc.opp) } : null;
    const lucky = won && place(won.sc.me) > mid ? { ...won, place: place(won.sc.me) } : null;
    pointsBits = {
      unlucky, lucky,
      carry: carry && carry.share >= 0.2 ? { ...carry, pts: lineFp(carry.line), of: score.get(carry.tid) } : null,
    };
  }
  // Hockey: every starter's three-goal game (the best goalie is the Players view's Best G, SPORT.recapPos)
  const isGoalie = line => !!(line.sa || line.gs);
  const mvp = best(weeks, x => x.v);
  // Football: the best team defense started
  const defense = isFootball() ? best(weeks.filter(x => x.p.pos[0] === 'DEF'), x => x.v) : null;
  // The Players view: the starters furthest above and below their season's value a game (2+ games, as Worst period;
  // a season of 3+ games), never the Best period or Worst period again; the best starter at each of the sport's
  // positions (SPORT.recapPos; on a phone recapPosPhone, where a sport has one) after the Best period, no one twice
  const brick = L.oneGame ? null : best(weeks.filter(x => x.line.gp1 >= 2), x => -x.v / x.line.gp1);
  // (this season's alone, not the blend the projections use; an archived season's own)
  const basis = String(basisNow()).startsWith('arch:') ? basisNow() : 'cur';
  const usual = x => { const raw = nbaById.get(x.p.nbaId), s = raw && nbaStats(raw, basis); return s && s.gp >= 3 ? lineValue(statLine(s)) : null; };
  const vs = weeks.filter(x => x.line.gp1 >= (L.oneGame ? 1 : 2)).map(x => ({ x, usual: usual(x) })).filter(o => o.usual != null)
    .map(o => ({ ...o.x, usual: o.usual, diff: o.x.v / o.x.line.gp1 - o.usual }));
  const same = (a, b) => !!b && a.p.nbaId === b.p.nbaId && a.tid === b.tid;
  const above = best(vs.filter(x => x.diff > 0 && !same(x, mvp)), x => x.diff);
  const below = best(vs.filter(x => x.diff < 0 && !same(x, brick)), x => -x.diff);
  // A starter counts at the positions of the lineup spots he filled that period (the owner's ask, Nov 28, 2026: Towns in
  // the C spot is a center, not a PF too): a PG spot, PG; a broad one (G, F, Flx), the positions he's eligible for in it.
  // Where the league's site doesn't say (Sleeper, ESPN, rosters saved before), every position he's eligible for
  const eligIn = s => (SPORT.elig || {})[s] || (SPORT.elig || {})[String(s).toUpperCase()] || null;
  const countsAt = w => {
    const slots = new Set(rps.map(rp => rp.owner.get(w.p.fid)).filter(o => o && o.on && o.tid === w.tid && o.slot).map(o => o.slot));
    const at = [...slots].flatMap(s => { const e = eligIn(s); return e ? (w.p.pos || []).filter(q => q === s || e.includes(q)) : []; });
    return at.length ? at : w.p.pos || [];
  };
  const posBest = list => {
    const taken = new Set(mvp ? [mvp] : []);
    return (list || []).map(([label, pos]) => {
      const x = best(weeks.filter(w => !taken.has(w) && countsAt(w).some(p => pos.includes(p))), w => w.v);
      if (x) taken.add(x);
      return x && { label, x };
    }).filter(Boolean);
  };
  const atPos = posBest(SPORT.recapPos), atPosPhone = SPORT.recapPosPhone ? posBest(SPORT.recapPosPhone) : null;
  // The Fantasy teams view: the closest final that had a winner, and in a points league the period's top score
  const decided = games.filter(g => g.won && g.margin > 0);
  // A category league's: the fewest categories apart, then the one whose tightest category won was closest (the owner's
  // ask, Nov 28, 2026: "won STL by 1"): each gap measured against how far apart that category's totals were across the
  // league that period (its standard deviation), so 1 STL and 5 PTS compare fairly. tight: { c, x, y } that category
  let nearest, king = null;
  if (isPoints()) nearest = best(decided, g => -g.margin);
  else {
    const cats = scoreCats(), val = (s, c) => (c.pct ? (s[c.att] ? s[c.made] / s[c.att] : null) : lineStat(s, c.key));
    const spread = cats.map(c => {
      const xs = R.map(S => val(S.tot, c)).filter(v => v != null), m = sum(xs) / (xs.length || 1);
      return Math.sqrt(sum(xs.map(v => (v - m) ** 2)) / (xs.length || 1));
    });
    // Category king (the owner's pick, Nov 28, 2026): the team furthest ahead of every other in one category, its lead
    // over the next team measured against that category's spread (the fewest in one that counts against you: TO)
    if (R.length > 2) {
      king = best(cats.flatMap((c, i) => {
        const vals = sortDesc(R.map(S => ({ tid: S.tid, v: val(S.tot, c) })).filter(x => x.v != null), x => (c.neg ? -x.v : x.v));
        if (vals.length < 3 || !spread[i]) return [];
        const lead = Math.abs(vals[0].v - vals[1].v);
        return lead > 1e-9 ? [{ c, tid: vals[0].tid, v: vals[0].v, next: vals[1].v, z: lead / spread[i] }] : [];
      }), k => k.z);
    }
    const tight = g => {
      let out = null;
      cats.forEach((c, i) => {
        const x = val(by.get(g.a).tot, c), y = val(by.get(g.b).tot, c);
        if (x == null || y == null || !spread[i] || (c.neg ? y - x : x - y) <= 1e-9) return;
        const z = Math.abs(x - y) / spread[i];
        if (!out || z < out.z) out = { c, x, y, z };
      });
      return out;
    };
    nearest = best(decided.map(g => ({ ...g, tight: tight(g) })), g => -g.margin - (g.tight ? Math.min(g.tight.z, 9) / 10 : 1));
  }
  if (est) { pointsBits = {}; regret = null; rank = null; }
  return {
    ...pointsBits, est,
    above, below, atPos, atPosPhone,
    nearest: est ? null : nearest, king,
    hats: isHockey() ? single.filter(x => !isGoalie(x.line) && lineStat(x.line, 'g') >= 3) : [],
    defense: defense && defense !== mvp ? defense : null,
    period, games: order,
    mvp,
    game: L.oneGame ? null : best(single, x => x.v), // one-game weeks: the player of the period's game
    // the Top games view: the period's ten best games by starters, best first
    top: sortDesc(single, x => x.v).slice(0, TOP_GAMES),
    // the least a starter did a game over the week, among those with 2 or more games (one short night isn't a week)
    brick,
    // the next four after each (Combined's small photos under the big one, the owner's ask, Nov 28, 2026)
    mvpNext: mvp ? sortDesc(weeks.filter(x => x !== mvp), x => x.v).slice(0, 4) : [],
    brickNext: brick ? sortDesc(weeks.filter(x => x !== brick && x.line.gp1 >= 2), x => -x.v / x.line.gp1).slice(0, 4) : [],
    dud: best(single, x => -x.v), // the single worst game
    // the most games missed; a tie lists up to three (the ones whose team played least first) and counts the rest
    missed: most ? missedBy.filter(x => x.games === most).sort((a, b) => a.sched - b.sched) : [],
    regret,
    teams: R.length,
    rank,
  };
}

// The week's top and bottom team in the results (and the picture's): 'top', 'bottom' or '' (their records green and red,
// recapRecord; no badges, the owner's ask, Nov 28, 2026), and why, for its tooltip
const recapMark = (X, tid) => (!X.rank ? '' : X.rank.top.includes(tid) ? 'top' : X.rank.bottom.includes(tid) ? 'bottom' : '');
function recapMarkTip(X, tid) {
  const top = X.rank.top.includes(tid);
  if (isPoints()) return `${top ? 'Most' : 'Fewest'} points this period: ${fmtFp(X.rank.score[tid])}`;
  const a = X.rank.rec[tid];
  return `${top ? 'Best' : 'Worst'} period in the league: ${a.w}-${a.l}${a.t ? `-${a.t}` : ''} against every other team`;
}

// The period's best and worst team's all-play record, beside its name in the results, green or red (the owner's ask,
// Nov 28, 2026: in place of the Best and Worst period cards and the Best / Worst badges): "(9-0)", "(1-7-1)"; '' for any other team
const recapRecord = (X, tid) => { const a = recapMark(X, tid) && X.rank.rec[tid]; return a ? `(${a.w}-${a.l}${a.t ? `-${a.t}` : ''})` : ''; };

// (≈: a Sleeper week the site could only estimate, buildRecap)
const scoreLine = sc => (sc.est ? '≈ ' : '') + (isPoints() ? `${fmtFp(sc.me)}–${fmtFp(sc.opp)}` : `${sc.me}–${sc.opp}${sc.ties ? `–${sc.ties}` : ''}`);

// The Recap's three views (the owner's ask, Nov 28, 2026): Combined, the highlights (the owner's picks: the Player of the
// period beside the Worst period, each with his big photo and the next four's small ones, the Best game beside
// the Worst game, the bench regret, the closest win); Players, the player awards; Fantasy teams, the team ones. The best and worst team: their all-play
// records in the results (recapRecord), no cards. [key, button, the picture's kicker word, the awards in order (recapItems)]
// Top games (Dec 6, 2026, after a stat graphic the owner liked): the period's best games, each a tall column in his NBA
// team's colors, side by side (the tab's scroll sideways), no awards; not football's (its lines are words)
const RECAP_VIEWS = [
  ['all', 'Combined', '', ['mvp', 'brick', 'game', 'dud', 'regret', 'nearest']],
  ['players', 'Players', 'PLAYER ', ['mvp', 'brick', 'game', 'dud', 'above', 'below', 'atPos', 'defense', 'hats']],
  ['teams', 'Fantasy teams', 'TEAM ', ['regret', 'missed', 'nearest', 'king', 'carry', 'unlucky', 'lucky']],
  ['games', 'Top games', 'TOP GAMES ', ['top']],
];
const TOP_GAMES = 10, TOP_GAMES_PIC = 8; // (the tab's columns; the picture's, which can't scroll)
const recapViews = () => RECAP_VIEWS.filter(r => r[0] !== 'games' || !isFootball());
const recapView = v => recapViews().find(r => r[0] === v) || RECAP_VIEWS[0];
// views without fantasy team awards or results: the share's Team names Show / Hide, and no Results card
const playersOnly = view => view === 'players' || view === 'games';

// a category's number as the recap writes it: a percentage ".482", a count "14" (or "7.5")
const catNum = (v, c) => (c.pct ? v.toFixed(3).replace(/^0/, '') : fmt(v, Math.abs(v - Math.round(v)) < 1e-6 ? 0 : 1));

// The standouts as { label, html, text for sharing } (no emoji, the owner's ask); a player's instead { label, text, p, tid,
// stats (his line in words), tiles (lineTiles), per (the games a week's line is a game of), score: [value or points, unit],
// any aside (a line under his numbers) }, drawn as a card with his photo; one naming players also { faces }. Names in a
// line are plain links, in line with the text. Each also { key }: its award's name in make. view: one of RECAP_VIEWS
// (keys: only these awards, in this order)
function recapItems(X, view = 'all', keys = null) {
  const team = tid => fxTeamName(tid);
  // "N. Jokić (his team)"; the sandbox's players on no team: the name alone
  const who = (p, tid) => (team(tid) ? `${p.name} (${team(tid)})` : p.name);
  const it = (label, html, text, more) => ({ label, html, text, ...more });
  const name = (p, bold) => playerBtn(p.nbaId, p.name, bold ? `<b>${esc(nameShown(p.name, p.nbaId))}</b>` : undefined);
  const unit = isPoints() ? 'FP' : 'VAL';
  const stand = (label, x, perGame, aside) => {
    const parts = fullLine(x.line, perGame), head = perGame ? `${gamesTag(x.line.gp1)}, per game: ` : '';
    return it(label, '', `${who(x.p, x.tid)}: ${head}${parts.join(', ')}${aside ? ` (${aside})` : ''}`, { p: x.p, tid: x.tid, stats: `${head}${parts.join(' · ')}`,
      tiles: lineTiles(x.line, perGame), per: perGame ? x.line.gp1 : 0, score: [isPoints() && !perGame ? fmtFp(x.v) : fmtValue(x.v, perGame ? 1 : 2), unit], aside });
  };
  // above or below his season: his value a game, beside his season's a game (the others show the period's whole value)
  // (short: what the Players view's short card shows, how far from his season)
  const versus = (label, x) => ({ ...stand(label, x, true, vsSeason(x)), score: [fmtValue(x.v / x.line.gp1), unit], short: [`${x.diff > 0 ? '+' : '−'}${fmtValue(Math.abs(x.diff))}`, unit] });
  // his period a game against his season's: "+2.1 over his 3.4 VAL a game this season"
  const vsSeason = x => `${x.diff > 0 ? '+' : '−'}${fmtValue(Math.abs(x.diff))} ${x.diff > 0 ? 'over' : 'under'} his ${fmtValue(x.usual)} ${unit} a game this season`;
  const final = g => `${fmtFp(g.sc.me)}–${fmtFp(g.sc.opp)}`;
  const make = {
    mvp: () => X.mvp && stand(X.week ? 'Best week' : 'Best period', X.mvp, !isOneGame()), // (X.week: the sandbox's, sandbox.js)
    mine: () => X.mine && stand("My team's best", X.mine, true),
    defense: () => X.defense && stand('Defense of the period', X.defense, false),
    // "#1 N. Jokić (his team), Dec 5 vs BOS: 59 FP, 18 PTS, ..." (the Top games view: one item a game, best first)
    top: () => (X.top || []).map((x, i) => {
      const o = stand(`#${i + 1}`, x, false), vs = gameVs(x), day = `${fmtMonthDay(x.date)}${vs ? ` ${vs}` : ''}`;
      return { ...o, text: `${who(x.p, x.tid)}, ${day}: ${o.score.join(' ')}, ${fullLine(x.line, false).join(', ')}`, x, day };
    }),
    game: () => X.game && stand('Best game', X.game, false),
    brick: () => X.brick && stand(X.week ? 'Worst week' : 'Worst period', X.brick, true),
    dud: () => X.dud && stand('Worst game', X.dud, false),
    above: () => X.above && versus('Above his average', X.above),
    below: () => X.below && versus('Below his average', X.below),
    atPos: () => (X.atPos || []).map(({ label, x }) => ({ ...stand(label, x, !isOneGame()), pos: label.replace(/^Best /, '') })),
    atPosPhone: () => (X.atPosPhone || []).map(({ label, x }) => ({ ...stand(label, x, !isOneGame()), pos: label.replace(/^Best /, '') })),
    missed: () => {
      if (!X.missed || !X.missed.length) return null;
      // nobody's photo: names in line with the text, as the others
      const who = (x, html) => (html ? `${name({ nbaId: x.nba, name: x.name }, true)} <span class="muted">${teamLink(x.tid)}</span>` : `${x.name} (${team(x.tid)})`);
      const g = X.missed[0].games, shown = X.missed.slice(0, 3), more = X.missed.length - shown.length;
      const list = html => shown.map(x => who(x, html)).join(', ') + (more ? ` and ${more} other${more === 1 ? '' : 's'}` : '');
      const tail = isOneGame() ? (X.missed.length > 1 ? 'each started without playing a game' : 'started without playing a game')
        : X.missed.length > 1 ? `each missed ${g} game${g === 1 ? '' : 's'} while starting` : `missed ${g} of ${X.missed[0].sched} games while starting`;
      return it('Street clothes', `${list(true)} ${tail}`, `${list(false)} ${tail}`, { faces: shown.map(x => ({ nbaId: x.nba, name: x.name })) });
    },
    regret: () => {
      if (!X.regret) return null;
      const r = X.regret, o = Math.sign(Math.round((r.sc.me - r.sc.opp) * 10)), res = o > 0 ? 'won' : 'tied';
      return it('Bench regret', `<b>${teamLink(r.tid)}</b>: starting ${name(r.w.inP)} over ${name(r.w.outP)} would have ${res} ${scoreLine(r.sc)}`,
        `${team(r.tid)}: starting ${r.w.inP.name} over ${r.w.outP.name} would have ${res} ${scoreLine(r.sc)}`, { faces: [r.w.inP, r.w.outP] });
    },
    hats: () => {
      if (!X.hats || !X.hats.length) return null;
      const list = html => X.hats.map(x => (html ? `${name(x.p, true)}${team(x.tid) ? ` <span class="muted">${teamLink(x.tid)}</span>` : ''}` : who(x.p, x.tid))).join(', ');
      const tail = X.hats.length > 1 ? 'each scored three goals in a game' : `scored ${fmt(lineStat(X.hats[0].line, 'g'), 0)} goals in a game`;
      return it('Hat trick', `${list(true)} ${tail}`, `${list(false)} ${tail}`, { faces: X.hats.map(x => x.p) });
    },
    carry: () => {
      if (!X.carry) return null;
      const c = X.carry, pct = Math.round(c.share * 100);
      return it('Carried', `${name(c.p, true)} scored ${fmtFp(c.pts)} of <b>${teamLink(c.tid)}</b>'s ${fmtFp(c.of)} (${pct}%)`,
        `${c.p.name} scored ${fmtFp(c.pts)} of ${team(c.tid)}'s ${fmtFp(c.of)} (${pct}%)`, { faces: [c.p] });
    },
    unlucky: () => {
      if (!X.unlucky) return null;
      const g = X.unlucky, said = `scored ${fmtFp(g.sc.opp)}, the ${g.place === 1 ? 'most' : ordinal(g.place) + ' most'} in the league, and still lost`;
      return it('Tough luck', `<b>${teamLink(g.b)}</b> ${said} to ${teamLink(g.a)} ${final(g)}`, `${team(g.b)} ${said} to ${team(g.a)} ${final(g)}`);
    },
    lucky: () => {
      if (!X.lucky) return null;
      const g = X.lucky, said = `won with ${fmtFp(g.sc.me)}, the ${g.place === X.teams ? 'fewest' : ordinal(g.place) + ' most'} in the league`;
      return it('Lucky win', `<b>${teamLink(g.a)}</b> ${said}, over ${teamLink(g.b)} ${final(g)}`, `${team(g.a)} ${said}, over ${team(g.b)} ${final(g)}`);
    },
    // the closest final that had a winner, any margin
    nearest: () => {
      if (!X.nearest) return null;
      const g = X.nearest, m = g.margin;
      const by = isPoints() ? `by ${fmt(m, m < 1 ? 2 : 1)}` : `by ${m} ${m === 1 ? 'category' : 'categories'}`;
      // its tightest category won: "Closest category: STL by 1 (9–8)", ".482–.479" a percentage's
      const t = g.tight;
      const close = t ? `Closest category: ${t.c.label} by ${catNum(Math.abs(t.x - t.y), t.c)} (${catNum(t.x, t.c)}–${catNum(t.y, t.c)})` : '';
      return it('Closest win', `<b>${teamLink(g.a)}</b> beat ${teamLink(g.b)} ${scoreLine(g.sc)}, ${by}`,
        `${team(g.a)} beat ${team(g.b)} ${scoreLine(g.sc)}, ${by}${close ? `. ${close}` : ''}`, close ? { aside: esc(close) } : {});
    },
    // "had 38 BLK, 14 more than the next team (24)"; TO: "the fewest TO, 18, 6 fewer than the next team (24)"
    king: () => {
      if (!X.king) return null;
      const k = X.king, c = k.c, gap = catNum(Math.abs(k.v - k.next), c);
      const said = c.neg ? `had the fewest ${c.label}, ${catNum(k.v, c)}, ${gap} fewer than the next team (${catNum(k.next, c)})`
        : c.pct ? `shot ${catNum(k.v, c)} ${c.label}, ${gap} better than the next team (${catNum(k.next, c)})`
        : `had ${catNum(k.v, c)} ${c.label}, ${gap} more than the next team (${catNum(k.next, c)})`;
      return it('Category king', `<b>${teamLink(k.tid)}</b> ${said}`, `${team(k.tid)} ${said}`);
    },
  };
  return (keys || recapView(view)[3]).flatMap(k => [].concat(make[k]() || []).map(x => ({ key: k, ...x })));
}

// The Players view laid out as the owner picked from the mocks (Nov 28, 2026): each best beside its worst (Player of the
// period and Worst period, Best game and Worst game, above and below his average), a side left empty when the
// league has no such award (Sleeper's one-game periods); the best at each position in one card; then the sport's own
// (Defense of the period, Hat trick) as the other views draw them. Rows: { pair: [best, worst] }, { pos: [items],
// phone: [the broad positions' items] or null }, or an item (the picture and the text: every position, as on a desktop)
// A view laid out (the tab's and the picture's rows): the Players view's below; Combined's highlights, its two pairs (a
// side left empty where the league has no such award), then the team awards; Fantasy teams', its awards
const recapRows = (X, view) => (view === 'games' ? [{ games: recapItems(X, 'games') }] : view === 'players' ? recapPlayerRows(X) : view === 'teams' ? recapItems(X, 'teams') : (items => {
  const get = k => items.find(x => x.key === k) || null, paired = ['mvp', 'brick', 'game', 'dud'];
  // (the first pair as lead cards: the big photo, and the next four, recapNext)
  const lead = k => { const x = get(k); return x && { ...x, lead: true, next: recapNext(X, k) }; };
  const pairs = [[lead('mvp'), lead('brick')], [get('game'), get('dud')]].map(pair => ({ pair })).filter(r => r.pair.some(Boolean));
  return [...pairs, ...items.filter(x => !paired.includes(x.key))];
})(recapItems(X, 'all')));
// The four after the Best period or the Worst period (the sandbox's every pair too: X[k + 'Next']): [{ p, tid, tip }], the
// tip "2nd: N. Jokić, his team: 1.8 VAL, 4 G" (a player on no team: his name alone; a game: its value; above or below his
// average: how far, a game)
function recapNext(X, k) {
  const unit = isPoints() ? 'FP' : 'VAL', game = k === 'game' || k === 'dud';
  const num = x => (k === 'brick' ? `${fmtValue(x.v / x.line.gp1)} ${unit} a game`
    : k === 'above' || k === 'below' ? `${x.diff > 0 ? '+' : '−'}${fmtValue(Math.abs(x.diff))} ${unit} a game ${x.diff > 0 ? 'over' : 'under'} his usual`
    : `${isPoints() ? fmtFp(x.v) : fmtValue(x.v, game ? 2 : 1)} ${unit}`);
  return (X[`${k}Next`] || []).map((x, i) => ({ p: x.p, tid: x.tid,
    tip: `${ordinal(i + 2)}: ${x.p.name}${fxTeamName(x.tid) ? `, ${fxTeamName(x.tid)}` : ''}: ${num(x)}${game ? '' : `, ${gamesTag(x.line.gp1)}`}` }));
}
function recapPlayerRows(X) {
  const items = recapItems(X, 'players'), get = k => items.find(x => x.key === k) || null;
  const rows = [['mvp', 'brick'], ['game', 'dud'], ['above', 'below']].map(([a, b]) => ({ pair: [get(a), get(b)] })).filter(r => r.pair.some(Boolean));
  const pos = items.filter(x => x.key === 'atPos');
  const phone = X.atPosPhone ? recapItems(X, 'players', ['atPosPhone']) : null;
  if (pos.length) rows.push({ pos, phone: phone && phone.length ? phone : null });
  return [...rows, ...items.filter(x => ['defense', 'hats'].includes(x.key))];
}

// A game's opponent from his team's schedule: "vs BOS", "@ BOS"; '' where it isn't there (a past season's)
const gameVs = x => { const v = x.team ? vsOn({ team: x.team }, x.date) : ''; return v ? (v[0] === '@' ? `@ ${v.slice(1)}` : `vs ${v}`) : ''; };
// a top game's numbers in its column: his value or points first, then the league's stats (shooting as makes/attempts,
// "17/30 FG"), no minutes: [[number, label]]
const gameNums = it => [[it.score[0], it.score[1]], ...cardTiles(it.tiles, 0).map(t => (t.made ? [t.made, t.k.replace('%', '')] : [t.v, t.k]))];
// how far down a column its team's colors reach: the game's value against the best one's (a game below zero, a sliver),
// so the row reads as bars hanging from the top
const gameReach = (v, top) => (top > 0 ? Math.max(0.08, Math.min(1, v / top)) : 0.5);
// The Top games view: one column a game, as the graphic the owner picked (Dec 6, 2026): the date, his round photo, his
// name, the opponent and his NBA team's logo, then his team's colors streaming down (as far as his game reached: gameReach),
// his numbers stacked at the bottom; his fantasy team under his name. The row scrolls sideways (tg-row)
function topGamesHtml(items) {
  const best = items.length ? items[0].x.v : 0;
  return `<div class="tg-row" tabindex="0" role="list" aria-label="Top games">${items.map(it => {
    const tc = TEAM_COLORS[it.x.team] || [], c1 = teamTint(it.x.team), c2 = tc.find(c => c !== c1 && /^#[0-9a-f]{6}$/i.test(c)) || c1;
    return `<article class="tg-col" role="listitem" style="--t1:${c1};--t2:${c2};--reach:${gameReach(it.x.v, best).toFixed(2)}">`
      + `<div class="tg-top"><div class="tg-k"><span class="tg-rank">${esc(it.label)}</span> ${esc(fmtMonthDay(it.x.date))}</div>${headshot(it.p, 56)}`
      + `<div class="tg-name">${playerBtn(it.p.nbaId, it.p.name, esc(nameShown(it.p.name, it.p.nbaId, 'last')))}</div>`
      + `<div class="tg-team">${teamLink(it.tid)}</div>`
      + `<div class="tg-vs">${esc(gameVs(it.x))}</div>${it.x.team && IMG && IMG.logos[it.x.team] ? teamLogo(it.x.team, 30) : ''}</div>`
      + `<div class="tg-streak" aria-hidden="true"><span></span></div>`
      + `<div class="tg-nums">${gameNums(it).map(([v, k], i) => `<div class="tg-num${i ? '' : ' tg-lead'}"><b class="${isBelowZero(v) ? 'pos-bad' : ''}">${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div>`
      + '</article>';
  }).join('')}</div>`;
}

// The address that opens this recap in the league: anyone in it can pick their team and land here (on its view, but Combined)
const recapUrl = (L, n, view = 'all') => `${location.origin}${location.pathname}?league=${encodeURIComponent(L.id)}&period=${n}${view !== 'all' ? `&view=${view}` : ''}#recap`;
// "Period 6 recap", "Period 6 player recap", "Period 6 team recap", "Period 6 top games"
const recapTitle = (X, view) => (view === 'games' ? `Period ${X.period.n} top games` : `Period ${X.period.n} ${recapView(view)[2].toLowerCase()}recap`);

// What Share sends: the view's standouts only (everyone already has the results in their league)
function recapText(L, X, view = 'all') {
  return [`${L.name} · ${recapTitle(X, view)}`, '', ...recapItems(X, view).map(x => `${x.label}: ${x.text}`)].join('\n\n');
}

// A standout on the Recap tab or the Draft Recap: a player award the award, his name (one initial: "T. Maxey") with
// his fantasy team after it, his numbers (his value or points first, then the league's stats, not minutes; a week's "4 G,
// per game" beside the award) or the award's words, kept short (the owner's ask, Nov 2026: no NBA team or positions, his photo's logo shows
// the team); any other the award and its line, with the faces of the players it names (or its flags: Passport's, a row a team; or its real teams' logos: a tied Homer's), and any aside under its line in
// the lighter text (a team award's standout player: "Quickest: Hart (5s)"). Every face the small round photo on the right, a player award's too (the owner's ask, Nov
// 2026; the share picture, shareCanvas, is laid out the same). label: the award's title as HTML (the Draft tab's opens its
// breakdown)
// a card's numbers: [value, label, class, tip] each "<b>7</b> REB"; a player's line in them (cardTiles: no minutes)
const tileSpans = list => list.map(([v, k, cls, tip]) => `<span${tip ? ` data-tip="${esc(esc(tip))}"` : ''}><b${cls ? ` class="${cls}"` : ''}>${esc(v)}</b> ${esc(k)}</span>`).join('');
const lineSpans = x => cardTiles(x.tiles, x.per).map(t => [t.v, `${t.k}${t.made ? ` ${t.made}` : ''}`, '']);
const standoutFaces = faces => `<div class="rx-faces">${faces.map(f => headshot(f, hsPx(44, 36))).join('')}</div>`;
function standoutCard(x, label = `<div class="rx-label"><span class="rx-award">${x.label}</span>${x.tiles && x.per ? ` <span class="rx-per">· ${gamesTag(x.per, false, true)}, per game</span>` : ''}</div>`) {
  if (!x.p) {
    const faces = (x.faces || []).filter(f => f && f.nbaId != null).slice(0, 3);
    const flags = (x.flags || []).filter(r => r.length), logos = (x.logos || []).filter(t => IMG && IMG.logos[t]).slice(0, 3); // (only logos the site has)
    return `<article class="rx-card rx-note"><div class="rx-body">${label}<div class="rx-text">${x.html}</div>${x.aside ? `<div class="rx-aside">${x.aside}</div>` : ''}</div>`
      + `${faces.length ? standoutFaces(faces) : ''}${flags.length ? `<div class="rx-flags">${flags.map(r => `<div>${r.map(flagImg).join('')}</div>`).join('')}</div>` : ''}`
      + `${logos.length ? `<div class="rx-logos">${logos.map(t => teamLogo(t, hsPx(44, 36))).join('')}</div>` : ''}</article>`;
  }
  const stats = x.tiles ? tileSpans([[x.score[0], x.score[1], isBelowZero(x.score[0]) ? 'pos-bad' : ''], ...lineSpans(x)])
    : `<span class="rx-words">${esc(x.stats)}</span>`; // (football's line, a draft award's: words)
  return `<article class="rx-card rx-player"><div class="rx-body">
    ${label}
    <div class="rx-name">${playerBtn(x.p.nbaId, x.p.name, esc(nameShown(x.p.name, x.p.nbaId, 'short')))}<span class="rx-team">${teamLink(x.tid)}</span></div>
    <div class="rx-stats">${stats}</div>${x.aside ? `<div class="rx-aside">${esc(x.aside)}</div>` : ''}
  </div>${standoutFaces([x.p])}</article>`;
}

// A player award's card in the Players view's pairs (the owner's pick, Nov 28, 2026), one row: his small photo, the award
// (a week's games after it), his name (one initial) and fantasy team, then his stat line to their right, where the room
// was (the owner's ask; on a phone all stacked), without his value (the owner's ask:
// VAL took the room); above or below his average leads with how far, his season's a game on hovering it. An empty side:
// an empty cell, so the worst stays on the right
const cardName = x => playerBtn(x.p.nbaId, x.p.name, esc(nameShown(x.p.name, x.p.nbaId, 'short')));
function standoutHalf(x) {
  if (!x) return '<div class="rx-empty"></div>';
  const lead = x.short ? [[x.short[0], x.short[1], isBelowZero(x.short[0]) ? 'pos-bad' : '', x.aside]] : [];
  const stats = x.tiles ? tileSpans([...lead, ...lineSpans(x)]) : `${tileSpans(lead)}<span class="rx-words">${esc(x.stats)}</span>`;
  // (as the lead card, with the small photo: his team after his name, the stats under them, all from the top: the owner's ask)
  return `<article class="rx-card rx-half"><div class="rx-body"><div class="rx-hrow">${headshot(x.p, hsPx(44, 36))}<div class="rx-ltxt">`
    + `<div class="rx-label"><span class="rx-award">${x.label}</span>${x.tiles && x.per ? ` <span class="rx-per">· ${gamesTag(x.per, false, true)}</span>` : ''}</div>`
    + `<div class="rx-name">${cardName(x)}<span class="rx-team">${teamLink(x.tid)}</span></div><div class="rx-stats">${stats}</div></div></div></div></article>`;
}
// Combined's lead card (the owner's ask, Nov 28, 2026): the player card's big photo (playerPhoto: him before his team's
// logo), the award, his name with his team after it (the owner's ask: the card no taller than the photo; under it on a
// phone), his stat line, then the next four's small photos stacked, each its place, name and
// number on hovering it (a tap opens his card)
function standoutLead(x) {
  const raw = nbaById.get(x.p.nbaId), photo = raw ? playerPhoto(raw, 'rx-ph') : headshot(x.p, 64);
  const lead = x.short ? [[x.short[0], x.short[1], isBelowZero(x.short[0]) ? 'pos-bad' : '', x.aside]] : []; // (above or below his average: how far)
  const stats = x.tiles ? tileSpans([...lead, ...lineSpans(x)]) : `<span class="rx-words">${esc(x.stats)}</span>`;
  const next = (x.next || []).length ? `<div class="rx-next"><span class="rx-next-k">${ordinal(2)}–${ordinal(x.next.length + 1)}</span><span class="rx-next-faces" style="--face:${hsPx(36, 28)}px">${
    // (2nd on top of 3rd and so on, the owner's ask: each a layer above the next; less overlap when the row has room, rx-next-faces)
    x.next.map((n, i) => `<span data-tip="${esc(esc(n.tip))}" style="z-index:${x.next.length - i}">${headshot(n.p, hsPx(36, 28))}</span>`).join('')}</span></div>` : '';
  // (on a desktop the small photos sit right of the award, so the words fit the big photo's height; on a phone, last)
  return `<article class="rx-card rx-half rx-lead"><div class="rx-body">${photo}<div class="rx-ltxt"><div class="rx-ltop">`
    + `<div class="rx-label"><span class="rx-award">${x.label}</span>${x.tiles && x.per ? ` <span class="rx-per">· ${gamesTag(x.per, false, true)}</span>` : ''}</div>${next}</div>`
    + `<div class="rx-name">${cardName(x)}<span class="rx-team">${teamLink(x.tid)}</span></div><div class="rx-stats">${stats}</div></div></div></article>`;
}
// The best at each position, in one card, a column each in one row: his photo, the position in its color (posTags), his
// name and fantasy team; no number (the owner's ask: kept to a row)
const standoutPositions = (list, cls = '') => `<article class="rx-card rx-poss${cls}"><div class="rx-body"><div class="rx-label"><span class="rx-award">Best at each position</span></div><div class="rx-pos">${
  list.map(x => `<div class="rx-pos-one">${headshot(x.p, hsPx(44, 36))}<div class="rx-pos-k">${posTags([x.pos])}</div>`
    + `<div class="rx-pos-n">${cardName(x)}</div><div class="rx-team">${teamLink(x.tid)}</div></div>`).join('')}</div></div></article>`;
// The rows as the tab draws them: a pair side by side, the positions' card, and the other awards two to a row (rx-grid)
function rowsHtml(rows) {
  const out = [];
  let grid = [];
  const flush = () => { if (grid.length) out.push(`<div class="rx-grid">${grid.join('')}</div>`); grid = []; };
  for (const r of rows) {
    if (r.games) { flush(); out.push(topGamesHtml(r.games)); continue; }
    if (!r.pair && !r.pos) { grid.push(standoutCard(r)); continue; }
    flush();
    out.push(r.pair ? `<div class="rx-pair">${r.pair.map(x => (x && x.lead ? standoutLead(x) : standoutHalf(x))).join('')}</div>`
      // (a sport with broad positions for phones: both cards, the screen's width shows one, rx-poss-wide / rx-poss-phone)
      : r.phone ? standoutPositions(r.pos, ' rx-poss-wide') + standoutPositions(r.phone, ' rx-poss-phone') : standoutPositions(r.pos));
  }
  flush();
  return out.join('');
}

function viewRecap() {
  const L = fxLeague();
  if (!L || !NBA) return '';
  const empty = (t, m) => `<div class="card"><div class="empty"><strong>${t}</strong>${m}</div></div>`;
  if (!hasWeekLineups(L)) return empty(`No recaps for ${esc(sourceName(L))}${isFootball() ? ' football' : ''} leagues yet`, "Recaps come from each period's real lineups, which the site doesn't read from those yet.");
  // the last game day's box scores tell whether a week is over before Fantrax says so
  if (!BOX) loadBoxes().then(() => { if (ui.tab === 'recap') render(); }).catch(() => {});
  else fillWeekFromEspn(L); // (the night a week ends, its last games from ESPN before the daily job saves them)
  const done = finishedPeriods(L);
  // (a league that starts late begins at ESPN's matchup for that week, not 1; a roto league has no weekly matchups)
  const first = Math.min(...(L.periods || []).map(p => p.n));
  if (!done.length) return empty('No finished periods yet', isFinite(first) ? `The first recap appears once period ${first} is over.` : 'This league has no weekly matchups to recap.');
  const period = done.find(p => p.n === ui.recapWeek) || done[done.length - 1];
  const P = pastWeeksOf(L, period);
  if (P.state === 'loading') return loadingCard(`Period ${period.n} recap`, `Loading the period's lineups from ${sourceName(L)}…`);
  if (P.state === 'error') return empty(`Period ${period.n} recap`, `Couldn't load the period's lineups (${esc(P.msg)}).`);
  const key = `${L.id}|${period.n}`;
  if (!recaps.has(key)) recaps.set(key, P.weeks && P.G ? buildRecap(L, P, period) : null);
  const X = recaps.get(key);
  if (!X) return empty(`Period ${period.n} recap`, `${sourceName(L)} hasn't shared this period's lineups.`);

  const me = myTeamId();
  // every finished period, newest by default: ‹ Period 2 › steps back through the earlier ones
  const picker = done.length > 1 ? stepper('recap-step', 'period', `<select class="ctx-team" data-change="recap-week" aria-label="Period">${done.map(p => `<option value="${p.n}" ${p.n === period.n ? 'selected' : ''}>Period ${p.n}</option>`).join('')}</select>`,
    { first: period.n === done[0].n, last: period.n === done[done.length - 1].n }) : '';
  // the finals, the week's top and bottom teams marked on the row's outer edge (before the left team, after the right)
  // (and its all-play record by the name, on the inner side: recapRecord)
  const rec = tid => { const r = recapRecord(X, tid); return r ? `<span class="rc-rec rc-${recapMark(X, tid)}" title="${esc(recapMarkTip(X, tid))}">${r}</span>` : ''; };
  const finals = X.games.map(g => `<li class="rc-final${g.a === me || g.b === me ? ' me' : ''}"><span class="rc-t${g.won ? ' won' : ''}">${teamLink(g.a)}${rec(g.a)}</span><span class="rc-score">${scoreLine(g.sc)}</span><span class="rc-t">${rec(g.b)}${teamLink(g.b)}</span></li>`).join('');
  // Combined, Players or Fantasy teams (RECAP_VIEWS), where the title was (the owner's ask: the picker says the period;
  // the title stays for screen readers), the picker centered (rx-head); the Players view leaves out the results
  const view = recapView(ui.recapView)[0];
  const items = rowsHtml(recapRows(X, view));
  return `<div class="card">
    <div class="card-head rx-head"><h2 class="sr-only">Period ${period.n} recap</h2><div class="rx-views">${segBtns('Recap view', 'recap-view', 'view', recapViews().map(([k, l]) => [k, l]), view)}${infoBtn('recap')}</div><div class="rx-pick">${picker}</div><div class="rx-share">${items ? shareBtn('recap-share', ` data-week="${period.n}" data-view="${view}"`) : ''}</div></div>
    ${items ? `<div class="rx-rows">${items}</div>` : '<p class="muted small" style="margin:0">Nothing stood out.</p>'}
  </div>
  ${playersOnly(view) ? '' : `<div class="card"><div class="card-head"><h2>Results</h2></div>
    <ul class="rc-finals">${finals}</ul>
    ${X.est ? `<p class="muted small" style="margin:8px 0 0">≈ estimated: Sleeper doesn't share this period's scores. The winners are Sleeper's. ${infoBtn('slpScores')}</p>` : ''}
  </div>`}`;
}

// ----- The recap's picture and its share (share.js draws and shares them) -----
// The picture of a week's recap: the view's standouts, then every final but in the Players view (no dates beside the
// league's name: kept short, the owner's ask). anon (the Players view's Team names: Hide, for posting outside the league,
// the owner's ask, Nov 30, 2026): no league or fantasy team names
const recapCanvas = (L, X, view = 'all', anon = false) => (view === 'games' ? topGamesCanvas({
  kicker: recapTitle(X, view).toUpperCase(), title: anon ? '' : L.name, items: recapItems(X, 'games').slice(0, TOP_GAMES_PIC), anon,
}) : shareCanvas({
  kicker: recapTitle(X, view).toUpperCase(), title: anon ? '' : L.name, items: recapRows(X, view), anon,
  games: playersOnly(view) ? [] : X.games, mark: tid => recapMark(X, tid), rec: tid => recapRecord(X, tid),
}));
const recapFileName = (L, X, view = 'all') => `${L.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'league'}-period-${X.period.n}${view === 'games' ? '-top-games' : view !== 'all' ? `-${recapView(view)[2].trim().toLowerCase()}s` : ''}.png`;
// The Recap's share (shareWith, share.js), of the view on screen
const recapShare = (L, X, view = 'all') => ({
  title: recapTitle(X, view), name: `${L.name} · ${recapTitle(X, view)}`, what: 'Recap', link: 'Full recap',
  text: recapText(L, X, view), url: recapUrl(L, X.period.n, view), file: recapFileName(L, X, view), alt: `${recapTitle(X, view)} for ${L.name}`,
  draw: anon => recapCanvas(L, X, view, anon), anonFile: recapFileName(L, X, view).replace(/^.*?(?=period-\d)/, ''),
  canHide: playersOnly(view), // (the other views name teams in their awards and results)
});

export {
  recaps,
  finishedPeriods,
  fullLine,
  lineTiles,
  cardTiles,
  buildRecap,
  recapMark,
  recapMarkTip,
  recapRecord,
  scoreLine,
  RECAP_VIEWS,
  TOP_GAMES,
  TOP_GAMES_PIC,
  recapViews,
  recapView,
  playersOnly,
  catNum,
  recapItems,
  recapRows,
  recapNext,
  recapPlayerRows,
  gameVs,
  gameNums,
  gameReach,
  topGamesHtml,
  recapUrl,
  recapTitle,
  recapText,
  tileSpans,
  lineSpans,
  standoutFaces,
  standoutCard,
  cardName,
  standoutHalf,
  standoutLead,
  standoutPositions,
  rowsHtml,
  viewRecap,
  recapCanvas,
  recapFileName,
  recapShare,
};
export function __set() { throw new Error("nothing settable"); }
