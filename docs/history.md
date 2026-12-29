# Weekly rosters, awards and finished weeks: js/history.js, js/awards.js

Part of the repo's notes: CLAUDE.md says which file covers what and how to keep them current. Read this before changing js/history.js, js/awards.js, or when a week counts as over.

- history: weekly rosters (`loadRosterWeeks`, cached per league; Fantrax's items `[id, on, null, slot]`, the lineup spot since Nov 28, 2026: a period saved without it is asked for again, once), arrivals (start/trade/pickup), season
  archives (`data/seasons/`), game logs (`loadGameLog`; `'cur'` = this season's box scores via `boxGameLog`),
  what the awards count (`pickupImpact`, `allPlayRecords`...: the Recap and the team cards use some too), past Rosters
- awards: the Awards tab (`viewAwards`, `viewAwardsSoFar`), each award's list (`seasonAwards`), and its breakdowns (every award but Biggest punt and
  Even Steven: a team's name opens one: `awardDetails`, `award-team`)
- A week is over (`periodOver`) at its end or once its last game day's box scores are all in (that day included): Fantrax ends a weekly
  period Monday evening when the next locks, a day after its last games. Recap, awards, past-week cards use it. So the Recap shows the
  night a week ends, not after the daily job, ESPN's finals of the week's unsaved days go into `BOX` (`fillWeekFromEspn`, live.js;
  from the Recap tab, once a minute at most; basketball only: ESPN's hockey lines lack stats). Every basketball final the live update
  reads goes into `BOX` the same way (`readBoxes` -> `addBoxGame`, `boxAdded`), so Matchups' dots and projection count a night as it ends.
- A finished matchup replayed: `benchSwaps` (each team's lineup and swaps; `periodRps`, its lineup periods), then `weekVsAverages`
  (each player against his averages before the week, missed games, the projection going in): Matchups' past week (docs/plan-ahead.md).

## Rules settled with the owner (keep them)
- Awards (current season "so far" + past seasons) all come from weekly starters (ACTIVE status) and game logs:
  Best draft (picks' games until first dropped, through trades, VAL or FP with nothing taken off, as the Draft tab's Season totals), Best manager
  (actual wins vs all-play record), Waiver Wire Wizard (pickups' games while starting; trades excluded),
  Street Clothes (games starters missed while starting), Biggest punt / Even Steven (real season totals),
  Old (was Unc Status: starters' ages, week-weighted), Steal / Bust of the Draft (one pick vs its rank over the season, Draft
  tab's Season totals; keepers excluded), Week of the Year (best all-play week), Heartbreak Hotel (losses by one
  category; points: under 5% of the winner), Benchwarmer Blues (bench players' games), Fan Boy (biggest share of
  starts from one NBA team). Seasons never mix.
- Awards' Share (Dec 13, 2026, for the season-end push to Sleeper football leagues): `awardsShare` (awards.js), from what
  `viewAwards` drew last (`awardsShown`): each award's winner a card in `shareCanvas`, with the player behind it (an award's
  `face`; Fan Boy's `logo`, his real team), its link `?league=<id>&awards=1#awards[/<past season>]` (`awards` is for the
  link's preview card, hosting/preview.js). A new award with a player behind it gets a `face` too.
- An award's total over games (a team's, a pick's, a pickup's, in the lists and each breakdown) is written one way, `fmtAmount` (core.js):
  "1,234 FP" or "12.3 VAL" (the owner's pick, Nov 23, 2026; it had been written four ways).
