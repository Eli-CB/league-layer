# Trends: js/trends.js

Part of the repo's notes: CLAUDE.md says which file covers what and how to keep them current. Read this before changing js/trends.js.

- Trends, a tab of its own after Players (`#trends`, `viewTrends`/`trendsCard`, trends.js; under the Recap until Nov 2026, the owner's ask; not football: in its `soonTabs`): Heating up / Cooling off (`ui.trendDir`), each player's last 5 games
  through the latest day of saved box scores against his average game before them (the mean, not the median, Dec 2, 2026, the owner's ask: blocks, steals and threes come in whole numbers, so a median sat on 0 for anyone with no block in half his games; 5+ earlier games; a regular: 15+ minutes, hockey 10), Minutes, then one top-5 list per
  category in the league's order (shooting % with volume in its place; points leagues: fantasy points; turnovers and any fewer-is-better category since Dec 2, 2026, the owner's ask: Heating up is fewer of them, so each stat's `good` (the change his team wants) ranks, picks and colors, `move` stays the plain change shown), then Shot attempts, ranked by the change per game; first by Value
  (`lineValue` now and its change): Rostered and Waivers (unowned). Notes from the box scores only (`teammateOut`: a teammate of `SPORT.minutes.core`+ minutes (24; hockey 18, never a goalie: a backup sits most games, and until Dec 4, 2026 one named nearly every hockey note) missing most of those games;
  minutes moved 4+). Owners are today's rosters. Info text `trends`. A list's name (every category, Rostered, Waivers) opens its card (the owner's ask, Nov 2026: `trend-cat`,
  `trendCardHtml`/`showTrendCard`, in the player card's dialog; `trendKit` is what the tab and the card share): everyone the list takes, 25 at a time, each one's last 5 games
  one by one (green above his usual, red below), Avg / Usual / Season / MIN / Change, sortable (`ui.trendSort`), direction and whose (All / Rostered / Waivers; the
  sandbox's My team / Everyone else) picked in it (`ui.trendCard`). The full-draw test never reaches it (the fixtures' season is too young for a trend): its own test checks names
- Share (the owner's ask, Dec 2, 2026: `trends-share`, `trendsShare`/`trendsCanvas`/`trendsText` in trends.js, `shareWith` in share.js): the direction on screen as a 1080 px picture,
  the value lists' top 5 then each category's top 3 (`TREND_SHARE`; the sandbox's one All players list its top 3 too, the owner's ask, Dec 2, 2026: as tall as Minutes beside it), two cards to a row, each row his number now and the change (green or red), his NBA team and whose he is
  or the top reason (`trendSections`, from the same `trendTops` the tab draws). A league's can Hide its names (`canHide`), its link `?league=<id>&trend=up|down#trends`
  (`openSharedLink` reads `trend`); the sandbox's has the site's address. The (i) says it. Checked headless (Dec 2, 2026), long names drawn smaller before they're cut.
