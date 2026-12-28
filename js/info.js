// League Layer: The (i) explanations.
// The site loads js/*.js in order (see index.html); they share one scope, like one file.
'use strict';

// ----- ⓘ explanations of how things are calculated -----
// what differs in the explanations between basketball and hockey (football replaces its own: SPORT.infoOver)
const infoHockey = (hockey, basketball) => (isHockey() ? hockey : basketball);
const minWords = () => SPORT.minutes.words.replace(/^min\b/, 'minutes'); // 'minutes', 'minutes of ice time'
const INFO = {
  win: ['Win chances', () => `
    <p><b>Projected totals.</b> For each category we add up every starter's per-game average × the games they play on your matchup days (from the NBA schedule). Players who are Out count zero. Bench games never count while lineups are locked for the week.</p>
    <p><b>Uncertainty.</b> Each player's game-to-game spread (standard deviation) comes from his NBA game logs: last season plus this season, games of 10+ minutes${infoHockey(' of ice time', '')}, at least 8 games. Spreads add up across every starter game, so a team's weekly total has a known range.</p>
    <p><b>Category win chance.</b> For counting stats: the chance your total beats theirs, using a bell curve with the gap divided by the combined spread. ${infoHockey('Losses and goals against are reversed (fewer wins). SV% and GAA come from the team\'s saves, shots against and goals against, with a spread for luck.', 'Turnovers are reversed (fewer wins). FG% and FT% use team makes ÷ attempts, with shot-making luck (binomial, widened 30%) as the spread.')}</p>
    <p><b>Lineups.</b> Both teams' starters as set on your league's site. Projections use the stats chosen in the league menu (smart blend by default).</p>
    <p><b>Points leagues.</b> Each side's projected fantasy points come from those totals × your league's points per stat. The spread combines every stat's spread, assuming stats in a game move together somewhat (correlation 0.35), and the win chance is the chance of outscoring them on that bell curve. The suggested lineup maximizes that chance, then projected points. We project ${infoHockey("goals, assists, points, plus/minus, penalty minutes, shots, hits, blocks, power-play and shorthanded goals and assists, game-winning goals, faceoffs won and lost and games played; a goalie's starts, wins, losses, overtime and shootout losses, shutouts, goals against, saves and shots against. Anything else your league scores is left out and listed in the top bar.", 'points, rebounds (offensive and defensive too), assists, steals, blocks, turnovers, threes made and attempted, field goals and free throws made, attempted and missed, two-pointers, double-doubles and triple-doubles (as how often a player gets one), fouls, plus/minus, minutes and games played. Anything else your league scores, like technicals, percentages or position-specific points, is left out and listed in the top bar.')}</p>
    <p><b>Sleeper leagues</b> count one game a week in each lineup slot, so each starter projects to one game: a game he's already played if it's at least his average or he has none left (the one Sleeper is counting), else his average game. Sleeper's bonuses (40-point games and the like) aren't projected.</p>
    <p><b>Locked</b> (🔒): a category you're 90% or better to win.</p>
    <p><b>Winning the week.</b> Categories are treated as independent, and we add up the chances of every way to take more than half of them. The projected category score is the sum of the category win chances.</p>`],
  suggest: ['How lineup suggestions work', `
    <p><b>Starting point.</b> Starters are ranked by games this week × (player value + 4), then fitted into your slots so every slot gets an eligible player.</p>
    <p><b>Search.</b> We try every single swap of a starter for a bench player that still fits the slots and keep the one that improves the goal most, repeating up to 6 times until nothing helps.</p>
    <p><b>The goal.</b> Your league gives one win to whoever takes more categories, so the goal is your chance of winning the week. Total categories won only breaks ties.</p>
    <p><b>Punting.</b> A category's win chance follows a bell curve, so adding stats to one you're far behind in (or far ahead in) barely moves it. Those categories effectively get ignored, and players are used where the matchup is close.</p>
    <p><b>Explaining it.</b> The suggested lineup is broken into one-for-one swaps, best first. Each swap's numbers assume the swaps above it are already made.</p>`],
  shading: ['Stat shading', () => `
    <p><b>Per game.</b> Each stat is compared with an average rostered player in your league: the ${BASE.pool || 'about 156'} players with the most minutes (its teams × roster spots), by ${seasonCtx && seasonCtx.label ? `${esc(seasonCtx.label)} per-game stats` : "this season's stats (smart blend: 10 games of last season mixed in, so it's steady early on)"}. Average ± spread:</p>
    <ul><li>${scoreCats().filter(c => !c.fp && !c.pct && BASE[c.key]).map(c => `${c.label} ${fmt(BASE[c.key][0], BASE[c.key][0] < 3 ? 2 : 1)} ± ${fmt(BASE[c.key][1], 2)}${c.neg ? ' (fewer is better)' : ''}`).join(', ')}</li>
    ${scoreCats().filter(c => c.pct && BASE[c.key]).map(c => `<li>${c.label}: (${c.label} − ${fmt(BASE[c.key][0] * 100, 1)}%) × attempts ÷ ${fmt(BASE[c.key][1], 2)}, so shot volume counts</li>`).join('')}</ul>
    <p><b>Week total.</b> The player's weekly number is compared with an average starter's week of about 3.5 games: (weekly total − average × 3.5) ÷ (spread × 3.5). The same weekly total always gets the same shade.</p>
    <p><b>Colors.</b> Green helps the category, red hurts it, getting stronger up to ±2.5 spreads. The Projected week row is shaded by your chance to win each category instead. Hover any number for the exact value.</p>`],
  dots: ['Schedule dots', () => `
    <p>One dot per matchup day, from the NBA schedule (a period longer than a week: a row a week). <b>Filled</b> dots are games already played; <b>rings</b> are games still to come.</p>
    <ul><li><b>Green:</b> a game. A bench player's games look the same, in his shaded row; they count only if he starts.</li>
    ${SPORT.steadyMinutes ? '' : `<li><b>Yellow:</b> a regular (20+ minutes a game) played well under his usual minutes: under 70% of his average and at least 8 fewer. Hover it for his minutes and the likely reason: an <b>injury</b> (he's been on the ESPN injury report since that game), a <b>blowout</b> (decided by 20 or more), <b>foul trouble</b> (5 or more fouls), or none of those, which usually means the coach's call.</li>`}
    <li><b>Light green ring:</b> an upcoming back-to-back night (the team also plays the day before or after). Players sometimes rest one of those nights.</li>
    <li><b>Flashing green:</b> a game on now he's playing in; a flashing ring, his team's game is on and he hasn't played yet.</li>
    <li><b>Red:</b> filled, his team played but he didn't; a ring, he's listed Out.</li></ul>
    <p>Hover any played game for his ${minWords()} and stat line. The number on the right is games this period; hover it for played and left. Projections use the real box score for games already played and project only the rest.</p>`],
  benchswaps: ['How the week ended', `
    <p><b>The final score</b> counts every game each team's starters played that week, from the league's real lineups that week and the box scores (like Season totals). The Lineups tables show each team's lineup that week: starters' games (what counted), the week total (green where that team won the category, red where it lost), and the bench's games, which didn't count.</p>
    <p><b>Bench swaps.</b> Each bench player is tried in place of each starter: his games that week count instead of the starter's, against the other team's real total. A swap only counts if the lineup could still be filled from the two players' positions (as they're listed now). In daily-lineup leagues the swap covers every day the starter started and the bench player sat.</p>
    <p>The best swaps are listed for both teams, one per bench player, with the categories that change hands: <b>+</b> now won, <b>=</b> now tied, <b>−</b> now lost. Green rows would have changed the result.</p>`],
  pastProj: ['The projection going in', () => `
    <p>What the week looked like before it started, rebuilt from the box scores: each starter's <b>averages before the week</b> (his games this season up to its first day), times his team's games that week while he was in the lineup. Its categories and win chance are worked out as this week's are (How the win chance works).</p>
    <p>A player with fewer than 3 games before the week (its first weeks, a rookie, someone back from injury) uses his season's averages as they are now instead.</p>
    <p>It isn't the projection the site showed at the time, which isn't saved: that one knew who was listed Out and left his games out, so a player who sat all week injured counts here as games missed.</p>`],
  pastShade: ['A finished week\'s shading', () => `
    <p><b>Per game.</b> Each number is what he averaged in the games he played that week, against his <b>averages before the week</b> (with fewer than 3 games before it, his season's). Green: better than usual, red: worse, stronger the bigger the gap, measured in how far apart rostered players are in that stat (as this week's board shades). Percentages count his makes over his own rate on the shots he took, so volume counts.</p>
    <p><b>Week total.</b> His week against what his averages projected over his team's games while he started, so <b>missed games count</b>: a starter who sat two of four games is red even if he played well in the other two. The bench's games didn't count, so a bench player is measured on the games he played.</p>
    <p><b>G</b> is games played; <b>3/4</b> in red, he played 3 of his team's 4 games while starting (hover it for the days he missed). ${isPoints() ? '<b>FP</b> is fantasy points.' : '<b>VAL</b> is what his games added to winning the week\'s categories (see Player value).'}</p>
    <p>Under each team's starters: the <b>Week total</b> (green where that team won the category, red where it lost) and the <b>Projected</b> week going in, shaded by its chance to win each category then.</p>
    <p><b>Sorting.</b> Tap a column's head to sort starters and bench by it, best first (fewest turnovers; a percentage by its makes over the league's average on its shots, so volume counts); tap again for the other way.</p>`],
  pastOver: ['Against their averages', () => `
    <p>Each team's starters, against their <b>averages before the week</b>, in ${isPoints() ? 'fantasy points' : 'VAL (categories won, see Player value)'}:</p>
    <ul><li><b>Better / worse than usual:</b> what his games added over his average game's worth, as many games. ${isPoints() ? 'Under him: his fantasy points a game that week, his average in brackets.' : 'The two categories that moved most are under him: what he averaged that week, his average in brackets.'}</li>
    <li><b>Missed games:</b> his team played while he was in the lineup and he didn't, each costing his average game.</li></ul>
    <p>The team's line adds those up: how they played plus the missed games is the week against its projection going in. Goalies are never counted as missing a game: a backup sits most of them.</p>`],
  slpScores: ['Sleeper basketball scores', `
    <p>Sleeper doesn't share its basketball weekly scores. It shares each week's final lineups, but in Lock-In leagues a lineup spot's game can come from a player moved out of it during the week, so counting those lineups can come out different from Sleeper's score, sometimes enough to change who won.</p>
    <p><b>Who won</b> is always Sleeper's own: each team's record says it week by week.</p>
    <p><b>Real scores</b> come from Sleeper's standings: each team's season total, which this site saves on this device each time it reads the league. A week's score is how much the total grew, so it's known for every week the site saw end (open the site at least once a week). Earlier weeks are estimated from the final lineups and marked <b>≈</b>, without the standouts that hang on a close score (Tough luck, Lucky win, Closest win, Carried, bench regret, the best and worst team's records).</p>
    <p><b>Season totals</b>' stats are estimated the same way; the standings' Pts for is Sleeper's own.</p>`],
  trends: ['Trends', () => `
    <p>Who's playing above (Heating up) or below (Cooling off) his usual line: each ${infoHockey('skater', 'player')}'s last 5 games through the latest day of saved box scores, against his average game before them. A player needs at least 5 earlier games, and about ${SPORT.minutes.regular} ${minWords()} a game to count as a regular.${infoHockey(' Goalies aren\'t in it.', '')}</p>
    ${infoHockey(`<p><b>The lists</b> follow your league: one for each counting category (fantasy points in a points league), then <b>Ice time</b>, the role change that usually comes before the stats do. Any category where fewer is better goes the other way: Heating up is less of it, Cooling off more.</p>
    <p><b>Ranked by the change per game</b>, not the percentage: going from 0.2 to 0.6 goals is +200% but a smaller change than 2 to 3 shots. The percentage is shown next to the numbers.</p>`, `<p><b>The lists</b> follow your league: one for each counting category (fantasy points in a points league), the shooting percentages for players taking real volume (8 shots, or 3 free throws, a game), then <b>Minutes</b> and <b>Shot attempts</b>, the role changes that usually come before the stats do. <b>Turnovers</b> (and any category where fewer is better) go the other way: Heating up is a player turning it over less, Cooling off more.</p>
    <p><b>Ranked by the change per game</b>, not the percentage: going from 1 to 2.6 threes is +160% but a smaller change than 15 to 21 points. The percentage is shown next to the numbers; a shooting percentage shows the makes a game above or below his usual rate.</p>`)}
    <p><b>Share</b> sends the direction on screen as a picture: the lists by value, then each category's top 3, every player's number now and how far it moved. In a league, Team names: Hide leaves out the league's and its teams' names, for posting outside it.</p>
    <p><b>Rostered</b> and <b>Waivers</b>: by Value, what a game of his is worth (categories won, or fantasy points in a points league), his last 5 against his usual game; the players on your league's teams who moved most, and the same for the players on no team.</p>
    <p><b>The sandbox</b> (no league connected): <b>My team</b> and <b>Everyone else</b> by Value instead (one <b>All players</b> list while My team is empty), values for a standard 9-category league.</p>
    <p><b>Notes</b> say why, where the box scores can: a regular teammate (${SPORT.minutes.core}+ ${minWords()} a game${infoHockey(', not a goalie', '')}) who missed most of those games, or ${infoHockey('ice time', 'minutes')} that moved by 4 or more. The fantasy team shown is who has him today.</p>
    <p><b>A list's name</b> opens it in full: every player in it, not just the top 5, game by game.</p>`],
  trendCard: ['A trend, player by player', () => `
    <p>Everyone this list takes, by the same rules as the Trends tab (a regular, and a counting stat that moved 15% or more), ranked by the change per game: the number by each name.</p>
    <p><b>Last 5 games</b>, oldest first: green above his usual game, red below (${infoHockey('a category where fewer is better', 'turnovers')}: green below). Hover one for its date, opponent and ${minWords()}. <b>Avg</b> is those five games' average, <b>Usual</b> his average game before them, <b>Season</b> every game he's played this season, and <b>${SPORT.minutes.short}</b> his ${minWords()} a game, usual → last 5.</p>
    <p><b>Change</b> is the average less his usual game, with the percentage under it.${infoHockey('', " A shooting percentage shows each game's makes and attempts, its attempts a game (usual → last 5), and the makes a game above or below his usual rate.")} <b>VAL</b> (value) is what a game of his is worth: categories won, or fantasy points in a points league.</p>
    <p><b>All</b>, <b>Rostered</b> (on one of your league's teams today) or <b>Waivers</b> (on none); in the sandbox, <b>My team</b> or <b>Everyone else</b>. A column's heading sorts by it.</p>`],
  recap: ['Period recap', `
    <p><b>Combined</b> shows the highlights: the Best period beside the Worst period, with the next four after each (hover one), the Best game beside the Worst game, the bench regret and the closest win. <b>Players</b> has every player award, <b>Fantasy teams</b> every team one and the results. <b>Top games</b> lines up the period's ten best games by starters, best first (scroll sideways): each in his team's colors, which reach further down the better the game, his numbers at the bottom; its picture has the top eight. Share sends the view on screen.</p>
    <p><b>Results</b>: the period's top team has its record in green and the bottom one in red: the record had it played every other team that period (9-0). In a category league they're the best and worst of those records; in a points league the most and fewest points. Hover one for the numbers.</p>
    <p>A finished period's standouts across the league, counted from that period's real lineups and the NBA box scores (as a finished period on the Matchups tab counts one matchup), then every matchup's result. Only starters count. Stat lines show your league's categories.</p>
    <ul><li><b>Best period:</b> the most value from a starter's games that period (categories won, or fantasy points in points leagues), with his per-game line.</li>
    <li><b>Best game:</b> the best single game by a starter, with his minutes.</li>
    <li><b>Worst period:</b> the starter who did the least a game over the period (2 or more games), with his per-game line.</li>
    <li><b>Worst game:</b> the worst single game by a starter, with his minutes.</li>
    <li>A starter who missed some of his NBA team's games while starting has his period's games in red, played of scheduled (2/5 G), as on the Matchups tab.</li>
    <li><b>Street clothes:</b> the starter who missed the most of his NBA team's games while in a starting lineup that period (injury, rest or coach's decision; the box scores can't tell which).</li>
    <li><b>Bench regret:</b> the one bench-for-starter swap that would have changed a result most (see Bench swaps on the Matchups tab, for a finished period).</li>
    <li><b>Points leagues:</b> <b>Carried</b>, the starter with the biggest share of his team's points (a fifth or more); <b>Tough luck</b>, the best score that lost, when it was in the league's top half; <b>Lucky win</b>, the worst score that won, when it was in the bottom half.</li>
    <li><b>Players view:</b> <b>Above his average</b> and <b>Below his average</b>, the starters furthest over and under their season's value a game (2 or more games); the best starter at each position he filled in the lineup (PG, SG, SF, PF and C, on a phone G, F and C; hockey F, D and G; football QB, RB, WR, TE and K), not the Best period again.</li>
    <li><b>Fantasy teams view:</b> <b>Closest win</b>, the final with a winner that was nearest a tie; in a category league the fewest categories apart, then the one whose closest category was tightest (each gap against how far apart that category's totals were across the league), which it names. <b>Category king</b> (category leagues), the team furthest ahead of all the others in one category, its lead measured against how far apart the league's totals were.</li>
    <li><b>Hockey:</b> every starter's <b>Hat trick</b>. <b>Football:</b> <b>Defense of the period</b>, the best team defense started.</li></ul>
    <p><b>Sleeper leagues</b> count one game a period for each starter, so a starter's period is the game that counted (the one whose fantasy points match Sleeper's for him that period, bonuses included). Best period is the best of those games and Worst game the worst; there's no separate Best game or Worst period. Street clothes is a starter who didn't play a game all period while his NBA team did, and a bench regret puts in the bench player's best game.</p>
    <p><b>Share</b> sends the standouts to your league chat with a link (everyone already has the results in their league). Anyone in the league who opens it connects the league and picks their team, then lands on this recap.</p>`],
  moves: ['Moves this period', `
    <p>Who each team added and dropped since last period's rosters: this period's moves so far, including the ones made before its first game. A player on no roster last period is an add (+), one on no roster now a drop (−), one who was on another team a trade (⇄).</p>
    <p>Fantrax shares each period's rosters but no list of transactions, so a player added and dropped again in between doesn't show. Rosters are as of the last time the league loaded; ↻ Reload in the settings menu brings the latest.</p>`],
  movesSlp: ['Moves this period', `
    <p>Every add, drop and trade Sleeper lists for this period, in the order they went through: a player picked up (+), one dropped (−), and what each side of a trade got (⇄), draft picks and waiver budget included. A waiver claim in a league with a budget shows its bid. A claim that failed isn't a move.</p>
    <p>Read each time the league loads; ↻ Reload in the settings menu brings the latest.</p>`],
  // the Players tab's one (i), kept short (the owner's ask, Nov 20, 2026): the Value column, each emoji and each filter
  // carry their own tips, so this says only what nothing on screen does
  perf: ['Players', () => {
    const cats = scoreCats().filter(c => !c.fp), neg = cats.filter(c => c.neg);
    const marks = [cats.some(c => c.pct) && '🧊 the coldest shooting', neg.length && `🧈 the most ${neg.some(c => c.key === 'to') ? 'turnovers' : neg.map(c => c.label).join(', ')}`].filter(Boolean);
    return `
    <p>${isPoints() ? "<b>FP</b> is fantasy points in your league's scoring." : "<b>VAL</b> (value) is categories won: what a player's games added to winning a week's categories, against not playing. A typical starter's game adds about 0.2, a monster night 0.7, and below 0 his team was better off without it. Shooting counts its volume, so 12/20 beats 2/2."} The list is ranked by it; tap a column to sort by that instead.</p>
    <p><b>Today</b> updates from ESPN every 30 seconds while games are on, a minute or so behind the broadcast; the rows hold their places between updates. A period or the season adds up each player's games, so more games rank higher; <b>Per game</b> is his average game${!isFootball() && !seasonSettled() ? " (for the season, from Stats used in the settings menu)" : ''}.</p>
    <p><b>Emojis</b> mark the leaders in what's shown: 🚀 the best and 🔥 the second best in each stat${marks.length ? `, ${marks.join(' and ')}` : ''}. On a single night, 🐐 or 💩 is one of the season's best or worst games.</p>
    ${fxLeague() ? `<p>On a player's photo (by his team's name on a phone), a dot shows his spot: filled is a starter, a ring on the bench, dotted on injured reserve${Object.values(fxLeague().rosters || {}).some(r => r.some(x => x.st === 'TAXI')) ? ', half filled on the taxi squad' : ''}.</p>` : ''}`;
  }],
  value: ['Player value', `
    <p>Value (VAL) is categories won per game: how much an average game of his adds to winning a week's categories, compared with not playing at all (the same as a single game on the Players tab). A typical starter is about 0.2; the best players 0.4 or more.</p>
    <p>Each category's share of an average team's week (your league's starters × 3.5 games) is divided by how far apart two teams usually finish in it, so every category weighs the same, as it does in the standings. Counting stats only add; turnovers take away, and FG% and FT% add or take away by shot volume against the league's average.</p>
    <p><b>Points leagues:</b> value is fantasy points per game (FP/G), using your league's points for each stat.</p>`],
  projection: ['Which stats are used', `
    <p><b>Smart blend (default):</b> this season's averages with 10 games of last season mixed in: (this season × games played + last season × 10) ÷ (games played + 10). Early on it leans on last season; after a month or two it's mostly this season.</p>
    <p>Switch to this season only, last season only, or the last 10 games under <b>Stats used</b> in the settings menu.</p>
    <p>That choice is for the start of a season. Once teams have played more than 10 games, everything uses this season's averages alone (last season's for a player who hasn't played yet), and the choice is gone until next season.</p>`],
  strengths: ['Category strengths', `
    <p><b>Who counts.</b> Each team's best players by their value this season, as many as a lineup starts, injured reserve left out. An end-of-bench player or a one-off start doesn't move it.</p>
    <p><b>Per player.</b> Those players' real per-game numbers: the average per player for counting stats, and FG% and FT% as total makes ÷ total attempts.</p>
    <p><b>League avg.</b> The same number averaged across every team in the league.</p>
    <p><b>Bar.</b> How far the team is from that league average, measured in the typical gap between teams (one standard deviation across the league). The bar reaches the edge at two gaps above or below. Fewer turnovers counts as above average.</p>
    <p><b>Rank and dots.</b> The team's place in that category, and every team on the same scale: this team is the bigger dot, your own team is orange.</p>
    <p><b>Who helped and hurt.</b> Click a category's row to show the players who helped most (green) and hurt most (red). Each player's own per-game number in that category, compared with the league average in the same row. For FG% and FT% it's their percentage and attempts a game ("<b>.700</b> on 6.2 FTA"), ranked by makes above or below what the league average would give at that volume, so a poor shooter who takes a lot of shots hurts more than one who rarely shoots. Hover a name for the detail.</p>`],
  roto: ['Roto', `
    <p><b>Roto</b> (rotisserie) has no weekly opponents. In each category every team is ranked by its season total, counting only its starters' games: the best gets as many points as there are teams, the worst 1, and tied teams split the points. A team's roto points are its categories' added up, and the most points wins the league.</p>
    <p><b>Percentages</b> (FG%, FT%) are the team's makes ÷ attempts over the whole season, so shot volume counts.</p>
    <p><b>Games limits.</b> A league can cap the games each lineup spot plays in a season. Games past the cap don't count, so once a team is near it, a better player's game is worth more than an extra one. <b>GP</b> is the games a team's starters have played; the Live tab shows yours against the limit, and when at this pace it runs out. Past it, the Matchups tab's daily bench swaps start only players worth one of the games left, and say whom to sit.</p>
    <p><b>Standings</b> shade each category by its points: greener toward first, redder toward last.</p>
    <p><b>The Live tab</b> shows your points and standing, and in each category your total, your points, how far you are behind the nearest team above you (<b>To pass</b>) and ahead of the nearest one below (<b>Lead</b>). Points and totals are ESPN's own.</p>
    <p><b>Player value</b> is the roto points a player's average game adds over the season, against not playing. In each category that's his number over how much of the stat moves a team one place in the standings: how far apart a league like yours spreads over a season (its teams, lineup spots and games limit), as if every team were somewhere in the middle. FG% and FT% count his makes over the league's average on his attempts. It ranks the Players tab, fills the lineups and grades the draft.</p>
    <p><b>Projected</b> (Standings, the Live tab, the Matchups tab's Season outlook): each team's totals so far, plus its roster's games from tomorrow to the league's last day. Each day the best players with a game fill its lineup; a player listed Out sits until ESPN's expected return, or two weeks without one. A team that would pass the games limit keeps its best games, the ones a manager near the limit would still start. Each category's projected points are 1 plus the chance of finishing ahead of each other team, given how unsure the rest of the season is (game-to-game swings, players' form, injuries), so they needn't be whole. Today's games are in ESPN's totals once played.</p>
    <p><b>Trades</b>: For your team is the change to your projected roto points at the season's end, with your roster and theirs swapped.</p>`],
  totals: ['Season totals', `
    <p><b>Who counts.</b> Fantrax keeps every team's lineup for each lineup period (a week, or a day in daily leagues). A player's games count for the team that had him <b>starting</b> in that period. Bench and IR games don't count, and a player who changed teams counts for whoever was starting him at the time.</p>
    <p><b>Player games.</b> Every starter's games added up, so it depends on how many starters your league has and how often their NBA teams played. A team with more player games has had more chances to pile up counting stats.</p>
    <p><b>Totals.</b> Counting stats are added up from this season's box scores (a past season uses its saved NBA game logs, back to 2016-17). FG% and FT% are total makes ÷ total attempts.</p>
    <p><b>Colors.</b> Each column is shaded from best in the league (green) to worst (red); fewer turnovers counts as better. Hover a number for its rank. <b>Avg rank</b> is a team's average rank across the categories.</p>
    <p><b>Sorting.</b> Click a column to sort it best first, and again to flip it. Until then, teams follow the standings.</p>`],
  builds: ['Category builds', () => `
    <p>How each team is built: its best ${state.slots.length} players by their value this season, as many as a lineup starts (injured reserve left out), on the latest rosters.</p>
    <p><b>A category's number</b> is the share of the league's other teams it would beat in that category in an average week, every team playing the same number of games: from its players' per-game averages and how much a week's numbers swing. Green is a strength, red a weakness. Hover one for the team's number a starter and its rank.</p>
    <p><b>Cats</b> adds them up: the categories it would win in an average week against a team from the league.</p>
    <p><b>Punting</b>: categories where it beats fewer than ${Math.round(BUILD_PUNT * 100)}% of the league, given up on or close to it.</p>`],
  fits: ['Trade fits', () => `
    <p>Every 1-for-1 swap between your team and each other team (no one on injured reserve), checked for both builds: each team's best ${state.slots.length} picked again after the swap, and the categories it would win in an average week against the league worked out again, as in Category builds.</p>
    <p>A swap shows when it adds at least ${fmt(BUILD_GAIN, 2)} of those categories to <b>both</b> teams: <b>you</b> and <b>them</b> are how many. A category near the middle counts most; one a team already wins easily, or has given up on, counts little. So the same swap can help two differently built teams at once.</p>
    <p>Up to ${BUILD_IDEAS} a team, the best for both first, no player in two of them; the teams whose swaps help most come first. Under each, the categories that move most for you. <b>Open in Trades</b> puts the swap in Trades, with each side's full numbers.</p>
    <p>It doesn't say whether a trade is fair: only how it fits each team's build. Draft picks aren't counted.</p>`],
  catsWon: ['Categories won', `
    <p><b>What it counts.</b> Every finished regular-season week, each team against its opponent that week: the categories it won, lost and tied, added up. <b>Win %</b> is the share it won, a tie counting half. Playoff weeks aren't counted.</p>
    <p><b>Each category.</b> The weeks the team won and lost that category (and tied, when it has). Green: it usually takes that category; red: it usually gives it up. Hover a cell for the detail.</p>
    <p><b>Where it comes from.</b> Each week's starting lineups and that week's box scores, counted as the Recap counts a final, so now and then a category can come out differently from your league site's (a stat correction, a category decided by one rebound).</p>
    <p><b>Sorting.</b> Click a column to sort it best first, and again to flip it. Until then, teams follow the standings.</p>`],
  pastRoster: ['Past rosters', `
    <p>Everyone the team had in its <b>starting lineup</b> for at least one week, from Fantrax's weekly rosters. Players who only sat on the bench or IR aren't listed.</p>
    <ul><li><b>How:</b> kept, drafted, picked up or traded for, by how he joined the team the first time he started for it. Keepers are players on the team's opening-week roster that it didn't draft.</li>
    <li><b>Wks:</b> weeks in the starting lineup.</li>
    <li><b>GP:</b> games played in those weeks; every stat comes from just these games.</li>
    <li><b>Missed:</b> games his NBA team played in those weeks without him (injury, rest or a coach's decision).</li>
    <li><b>VAL</b> (value): each game valued like a single game on the Players tab: categories won against not playing (fantasy points in points leagues), added up for Totals or averaged for Per game.</li></ul>`],
  // the Trades tab's proposal (tradeCard, trades.js): everything its table shows, so the table itself carries no notes
  trade: ['Trade proposal', () => { const P = fxLeague() ? playoffDays() : null; return `
    <p><b>GP</b> and <b>Missed.</b> His games this season, and the games his ${SPORT.name} team has played without him: hurt, resting, out of the rotation, or not on the team yet.${isHockey() ? ' A goalie has none: a healthy backup sits most games.' : ''}</p>
    <p><b>Playoff G.</b> His team's games in your league's playoffs${P ? `, ${playoffWeeks(P)}` : ''}, only those still to play once they've started. A goalie's are his expected starts; in a Sleeper league, where one game a week counts, it's the playoff weeks he plays in.</p>
    <p><b>The stats</b> are each player's average game (the settings menu's Stats used), and each side's total adds them up (a side getting one player: his own row). FG% and FT% count volume: each side's makes and attempts a game are under its percentage, and the side marked is the one with more makes over the league average on its attempts, so a few shots at a high percentage don't outweigh many at a good one.${lineCats().some(c => c.shot) ? ' A points league scoring both makes and attempts (or misses) shows them as one column, "8.2/17.1 FG", with the points they score under each side\'s total: the side marked scores more from them.' : ''}</p>
    <p><b>VAL</b> is each player's value per game (see Player value). Under a side's total is its value over a waiver player, which is what's compared: every player in a deal takes a roster spot someone off waivers could fill, so two good players for one star add more only if they're worth more than the star plus the waiver player you'd otherwise have.</p>
    ${isRoto() ? '<p><b>For your team</b>: what the trade does to your projected roto points at the season\'s end, in each category and in all (see Roto). Hover a category for your projected total and points, now and after.</p>'
      : '<p><b>For your team</b>: what the trade does to your active (non-IR) roster\'s per-game totals in each category, your playoff games, and the net value over a waiver player. Hover a category for now and after.</p>'}
    <p><b>Draft picks</b> aren't in the numbers: next season's draft order isn't known yet.</p>
    <p>Whether a deal is worth it is yours to judge.</p>`; }],
  // the sandbox (sandbox.js): My team and Live
  sandbox: ['The sandbox', `
    <p>Everything here works without a league. The two menus at the top right pick the <b>sport</b> (basketball or hockey: each keeps its own team and players followed) and the <b>scoring</b>: the sport's standard categories (basketball's 9: points, rebounds, assists, steals, blocks, threes, turnovers, FG% and FT%; hockey's goals, assists, +/−, shots, hits, blocks, wins and save %), a site's standard points (basketball: ESPN's default since 2020, or Yahoo's head-to-head points), or <b>your own points</b>, each stat's value as your league gives it (Edit your points, in the scoring menu). Each player's numbers are his average game this season.</p>
    <p><b>My team</b> holds up to ${SANDBOX_MAX} of any NBA players: add them by name here, or from any player's card (his name opens it, on every tab). They're marked on the <b>Players</b> tab (Filters: My team or everyone else) and get their own list on <b>Trends</b>. Under the table, the team's per-game totals: every player's average game added up.</p>
    <p><b>Live</b> follows up to ${WATCH_MAX} players, on My team or not, as their games are played. <b>Recap</b> shows last week's top players across the sport. <b>Trades</b> sends any of My team's players for anyone, and shows the deal as a league's trade proposal: its <b>For your team</b> row is what it does to My team's per-game totals.</p>
    <p>My team and the players you follow are kept on this device, apart from any league you connect, and stay for your next visit. Your leagues are in the menu at the top left: picking one leaves the sandbox, and Sandbox in that menu brings you back.</p>`],
  watch: ['Live', () => `
    <p>Each player's game and stat line as it's played: ESPN's box scores, which your browser asks for every 30 seconds while games are on (a minute with your browser's data saver on). ESPN runs a minute or so behind the broadcast. A number flashes green or red as it changes: green for what helps (a make, a rebound), red for what hurts (a miss, a turnover).</p>
    <p>During a game the dot by the clock is solid while he's on the ${infoHockey('ice', 'floor')} and light while he's on the bench or between periods. <b>VAL</b> (value) is what the game has added so far to winning a week's categories, against not playing (see Players).</p>
    <p>Until today's first ${SPORT.game.start} it shows the last game day; Today then shows each game's ${SPORT.game.start}. Players on a game now come first, then finished games, then games still to come, then players with no game (and their next one).</p>
    <p><b>Week</b>: Monday to Sunday so far. Each player's games played and still to come (a game on now with its clock), his stats from those games added up, and their value; players on a game now first, then by that value.</p>`],
  sbRecap: ['Recap', () => `
    <p>A finished week's top and bottom players across the whole sport, Monday to Sunday, counted from the box scores and valued in the scoring picked (categories won, or fantasy points). Only the top ${SB_RECAP_TOP} players by value a game (in the scoring picked) count, and every game of theirs: there's no league, so no lineups. Each best is beside its worst, with the next four after each (hover one). The latest week first; the arrows step back through earlier ones.</p>
    <ul><li><b>Best week:</b> the most value from a player's games that week, with his per-game line. <b>Worst week:</b> the least a game, over 2 or more games, among regulars (${SPORT.minutes.regular}+ ${SPORT.minutes.words} a game this season).</li>
    <li>A player who missed some of his team's games that week has his week's games in red, played of scheduled (2/5 G).</li>
    <li><b>Best game</b> and <b>Worst game</b> (a regular's) with his minutes, the next four each another player's.</li>
    <li><b>Above</b> and <b>Below his average:</b> furthest over or under his season's value a game (2 or more games that week, 3 or more this season), never the Best or Worst week again.</li>
    <li><b>My team's best:</b> the best week by one of yours (in the top ${SB_RECAP_TOP} or not), when the Best week isn't already.</li></ul>
    <p>Share sends it as a picture, or the text with a link to the site.</p>`],
  storage: ['Saved on this device', `
    <p>To keep requests to Fantrax and ESPN low, the site saves what it fetches in this browser: each league you open (the five most recent, read again from its site now and then: opening the page after half an hour, coming back to it after a few minutes, and around each lineup lock; ↻ Reload any time), each site's player list (and Fantrax's ADP, refreshed daily), and finished weeks' lineups (the 8 most recently used leagues and seasons; a finished week never changes).</p>
    <p>Your leagues, team picks and settings are saved too. Browsers allow about 5 MB per site. <b>Clear saved league data</b> removes only what came from Fantrax and ESPN; it's fetched again the next time it's needed.</p>`],
  awDraft: ['Best draft', `
    <p>Everything a team's draft picks produced over the season: every game each pick played from the draft until he was first <b>dropped</b> to free agency, whether he was starting or on the bench. A pick who's <b>traded</b> keeps counting for the team that drafted him; one who's dropped stops counting (if someone picks him up later, that's their Waiver Wire Wizard).</p>
    <p>Each game counts its value (VAL), so staying healthy pays; points leagues add up fantasy points. The Draft tab's Season totals counts the same way.</p>
    <p>Totals don't adjust for draft slot, so a great first-round pick usually out-produces a late-round steal. The Draft tab grades each pick against its slot (+/−).</p>
    <p>Tap a team's name to see its best and worst picks.</p>`],
  awManager: ['Best manager', `
    <p>Who won more than their team's play deserved: <b>actual wins</b> (from Fantrax's standings, ties counting half) minus <b>expected wins</b> from an <b>all-play record</b>.</p>
    <p><b>All-play.</b> Each finished regular-season week, a team's real totals (every game its starters played that week, from Fantrax's weekly lineups and the NBA box scores) are matched against <b>every</b> other team's, not just that week's opponent. A team that would have beaten 8 of 9 teams gets 0.89 of a win for the week; one that would have beaten 2 of 9 gets 0.22. Ties count half.</p>
    <p><b>Expected wins</b> are those weekly shares added up. Winning more than that means drawing weak opponents in good weeks and avoiding strong ones in bad weeks, mostly schedule luck. In leagues where every category counts, it's the same with categories: the share of categories won against every team.</p>
    <p>The week still underway doesn't count, and neither do playoff weeks. The totals come from box scores, which can differ slightly from Fantrax's (stat corrections, the odd game counted in a different week), so expect small gaps.</p>
    <p>Tap a team's name to see its luck week by week.</p>`],
  awWaiver: ['Waiver Wire Wizard', `
    <p>What free-agent and waiver pickups did for the team that picked them up: every game a pickup played in a week he was in that team's <b>starting lineup</b>, each valued like a single game on the Players tab (fantasy points in points leagues), added up.</p>
    <p>A pickup who started one week counts for that week only, and he counts even if he was dropped later. Only games that hurt the team (below 0: very poor shooting and turnovers with little else) lower the total.</p>
    <p>Fantrax has no public transaction log, so this follows each player through every week's rosters: on his team from week 1 means drafted or kept; on another team's roster the week before he arrived means a <b>trade</b>, which doesn't count; on nobody's roster means a <b>pickup</b>. A player dropped and claimed by another team in the same week looks like a trade.</p>
    <p>Sleeper leagues count one game a week for each starter, so a pickup's week is the game that counted.</p>
    <p>Tap a team's name to see which pickups helped and hurt.</p>`],
  awSteal: ['Steal of the Draft', `
    <p>The single pick that beat its draft slot by the most: where he was taken against where he ranks among all the draft's players over the season, as the Draft tab's Season totals ranks them (value per game times games played; fantasy points in points leagues). Pick 98 ranking 10th is +88. Keepers aren't picks, so they don't count.</p>
    <p>Tap a team's name to see its best picks.</p>`],
  awBust: ['Bust of the Draft', `
    <p>The single pick that fell furthest short of its draft slot: where he was taken against where he ranks among all the draft's players over the season. A player who hasn't played ranks below everyone who has, so an early pick lost to injury lands here.</p>
    <p>Tap a team's name to see its worst picks.</p>`],
  awWeek: ['Week of the Year', `
    <p>Each team's best single week: its starters' totals that week against every other team's, as if it had played them all (the all-play behind Best manager). The most teams beaten wins; a tie goes to the bigger average margin. Finished regular-season weeks only.</p>
    <p>Tap a team's name to see that week's numbers and where each ranked in the league.</p>`],
  awHeart: ['Heartbreak Hotel', `
    <p>The most matchups lost by a single category (4-5, or 4-4-1 counts as a tie, not a loss). Points leagues: losses by less than 5% of the winning score. Counted from the box scores, so a week can differ slightly from your league site's.</p>
    <p>Tap a team's name to see each close loss.</p>`],
  awBench: ['Benchwarmer Blues', `
    <p>The most value left on the bench: every game a player played in a week he wasn't in the team's starting lineup, valued like a single game on the Players tab (fantasy points in points leagues). Not every bench game could have counted (someone had to sit), so it's how much a team's bench did, not how much it lost.</p>
    <p>Tap a team's name to see whose games sat.</p>`],
  awFan: ['Fan Boy', `
    <p>The biggest share of a team's starts from players on one NBA team. A start is a player in the starting lineup for a week, counted for the NBA team he played for that week, so a player traded mid-season counts for both.</p>
    <p>Tap a team's name to see its five NBA teams.</p>`],
  awStreet: ['Street Clothes', `
    <p>Games a team lost to players sitting while they were in its <b>starting lineup</b>. For each week, Fantrax's rosters say who started; for each starter, every game his NBA team played that week without him counts one.</p>
    <p>Bench and IR players don't count, and neither do games before a player joined the team or after he left it, so a player traded or dropped mid-season counts only for the weeks a team started him. Injuries, rest and coach's decisions all count the same: the game logs can't tell them apart.</p>
    <p>A team's schedule comes from that season's NBA game logs (every day any of its players played). A player who didn't play at all that season is placed on his current team.</p>
    <p><b>Sleeper leagues</b> count one game a week for each starter, so a missed game costs nothing while another one counts. There, each start counts one when the starter played no game at all that week while his NBA team did: an empty start.</p>
    <p>Tap a team's name to see which starters missed the most.</p>`],
  awPunt: ['Biggest punt', `
    <p>Each team's season totals (every game its starters played, week by week, the same numbers as the Standings tab's Season totals), compared with the league's other teams category by category, in team-to-team spreads. The award goes to the single category furthest below the league average.</p>`],
  awSteven: ['Even Steven', `
    <p>Each team's season totals (every game its starters played, week by week, the same numbers as the Standings tab's Season totals), compared with the league's other teams category by category, in team-to-team spreads. The most balanced team has the smallest spread between its best and worst categories.</p>`],
  awUnc: ['Old', `
    <p>The oldest <b>starting lineups</b>. Every week, Fantrax's rosters say who each team started; each starter's age that week is averaged over all of the team's starter-weeks, so a player who started 20 weeks counts 20 times as much as one who started once. Bench and IR players don't count.</p>
    <p>Ages come from ESPN birth dates. Players without one on record (mostly those no longer in the NBA) are left out.</p>
    <p>Tap a team's name to see the players who moved its average most.</p>`],
  draft: ['How draft picks are graded', `
    <p><b>Now.</b> Every drafted player is ranked using only this season's stats (see Player value). Players who haven't played yet rank below everyone who has.</p>
    <p><b>Per game or season totals.</b> The toggle at the top re-ranks the whole tab. <b>Per game</b> ranks by value per game, so a player who's missed time isn't held against his pick. <b>Season totals</b> also counts games played: value per game times games (total fantasy points in points leagues), so a high pick who's missed time ranks near the bottom.</p>
    <p><b>+/−.</b> Draft slot minus current rank. A #40 pick who's playing like the #5 player is +35; a #3 pick playing like #50 is −47.</p>
    <p><b>Past seasons.</b> A past draft is graded the same way, on that season's games, so the rank is where each player finished.</p>
    <p><b>Your league's season, not the NBA's.</b> Only games from your league's first week to its last (playoffs included) count. A league that ends weeks before the NBA's regular season does, or starts after opening night, isn't graded on games it never played. This season, that cut starts once your league's season is over (or from the start, for a league that began late).</p>
    <p><b>Team drafts.</b> The average +/− across all of a team's picks. Total value adds up the per-game value of every pick who has played.</p>
    <p><b>Colors.</b> Each pick and keeper is shaded green (outplaying his slot) to red (underplaying it). Early in the season, a single game can move these a lot.</p>
    <p><b>Keepers</b> fill the top two rows. This season, the one with the better Fantrax ADP is graded as if he were the #5 pick, the other as the #15 pick, against where he ranks among this year's picks and the other keepers, so only one keeper can be #1. In a past season, the better keeper is the one with more value per game the season before (today's ADP says nothing about a past draft).</p>
    <p><b>Board.</b> One row per round, one column per draft slot. Traded picks stay in their original slot, marked with the team that made the pick. "No pick" means the slot went unused.</p>`],
  draftAwards: ['Draft Recap', `
    <p>This season's draft, for the league to share. Two awards go against <b>consensus ADP</b> (Fantrax's average draft position, from every draft on Fantrax); the rest come from the players themselves.</p>
    <p><b>Consensus spot.</b> Where consensus would take a player in this draft: his place in ADP order once the league's keepers are off the board. In a keeper league pick #1 is the first player after the keepers, so a pick is compared with the players who were there to take. In a dynasty league's rookie draft, every player already on a roster is off the board too (as rosters stand now), and a rookies-only draft is compared with this year's rookies alone.</p>
    <p><b>Reach</b> is the pick taken furthest ahead of his consensus spot (taken #73, consensus #159: 86 picks early). <b>Fall</b> is the other way: the pick taken furthest past it, who fell to them.</p>
    <p><b>Trigger Finger</b> and <b>Clock Milker</b>: the fastest and slowest picking teams, by each team's average pick time, with the winner's quickest (or longest) pick. A pick's time is the wait since the pick before, so a pause in the draft counts as pick time. Fantrax leagues only: ESPN, Sleeper and Yahoo don't say when each pick was made. Fantrax rewrites an old draft's pick times, so a past season's are lost.</p>
    <p><b>Glass</b> is the team whose players missed the most games a season over the last two seasons: his team's 82 less the games he played, for any reason. A season he wasn't in the league yet doesn't count (so a rookie has none); one he sat out whole counts as all 82 missed. Goalies are left out, since a healthy backup sits most games.</p>
    <p><b>Young</b> and <b>Old</b>: the youngest and oldest players on average, by age on draft day, with the winner's youngest (or oldest) player.</p>
    <p><b>Homer</b> drafted the most players from one real team (by each player's team now), and <b>Passport</b> from the most countries.</p>
    <p>Glass, Young, Old, Homer and Passport count each team's keepers with its picks: its whole roster on draft day. The ADP and pick-time awards are picks only. Team awards count teams with at least half as many picks as the most of any team, and a tie names every team in it.</p>
    <p><b>The breakdowns.</b> Tap an award's title for the whole list behind it. A name opens his card.</p>
    <p>A past season has no awards here: today's ADP, ages and teams say nothing about a draft from another year.</p>`],
  board: ['Reading the draft board', `
    <p><b>Each cell</b> is one pick: the pick number, the player, and his <b>+/−</b>.</p>
    <p><b>How a pick is ranked.</b> Every drafted player is ranked against the others using this season's stats so far, or that season's full stats for a past draft. #1 is the best player of the whole draft class. Players who haven't played rank below everyone who has.</p>
    <p><b>Per game or season totals</b> (the toggle at the top of the tab). Per game ranks by value per game (fantasy points per game in points leagues). Season totals also counts games played, so missed games pull a player down: total fantasy points in points leagues, or value per game times games in category leagues.</p>
    <p><b>+/−</b> is the pick number minus that rank. A #40 pick playing like the #5 player is <b>+35</b>; a #3 pick playing like #50 is <b>−47</b>. "DNP" means he hasn't played.</p>
    <p><b>Colors.</b> Green is outplaying the slot, red is underplaying it, getting stronger the bigger the gap. Hover a cell for the player's rank.</p>
    <p><b>Layout.</b> One row per round, one column per draft slot. A traded pick stays in its original slot, marked "by" the team that made it. "No pick" means the slot went unused.</p>
    <p><b>Keepers</b> fill the K rows at the top. This season, the one with the better Fantrax ADP is graded as if he were the #5 pick, the other as the #15 pick. A past season's keepers (players on a team's opening-week roster it didn't draft) are graded the same way, the better one being the one with more value per game the season before; keepers don't count toward any award.</p>`],
  data: ['Where the data comes from', `
    <ul><li><b>NBA.com:</b> active players, last season's stats and game-to-game spreads, and (when reachable) the schedule and box scores.</li>
    <li><b>ESPN:</b> the injury report, plus the schedule and box scores on the website's daily refresh, since NBA.com blocks the cloud servers that run it. Both give identical numbers.</li>
    <li><b>Fantrax or ESPN</b> (wherever your league is): your league's position eligibility, every team's roster and lineup, matchups, and who's available.</li></ul>
    <p>NBA stats, box scores and injuries refresh every night at about 4 a.m. Eastern, after the last games finish. The site's own league gets its Fantrax data (rosters, lineups, matchups, draft) in that same refresh; every league is read again from its site now and then: opening the page, coming back to it, and around each lineup lock (if it's been hours, the time shows in amber at the top; tap it). For the latest any time, use ↻ Reload in the ⚙ menu.</p>`],
  // the footer's Privacy link (its own words were the footer's line until Nov 27, 2026, the owner's ask: what's sent is
  // reportError's body and the Web Analytics beacon, docs/hosting.md; keep this in step with them)
  privacy: ['Privacy', `
    <p><b>Your leagues stay in your browser.</b> The leagues you add and your settings are saved on this device. There's no account.</p>
    <p><b>Fantrax leagues are read through League Layer's server,</b> which asks Fantrax for them and holds the answers in memory for a few minutes to a few hours, so Fantrax is asked less. ESPN and Sleeper leagues are read straight from their sites.</p>
    <p><b>Visits are counted without cookies</b> (Cloudflare Web Analytics): how many people visit and which pages, nothing that follows you from site to site.</p>
    <p><b>If a page breaks,</b> the error is sent so it can be fixed: the error message, the page, the league's ID and your browser and device type. Reports are kept for 30 days.</p>`],
};

const infoBtn = key => `<button type="button" class="info-btn" data-action="info" data-key="${key}" aria-label="How this is calculated" title="How this is calculated">i</button>`;
