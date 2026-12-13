# Builds: js/builds.js

Part of the repo's notes: CLAUDE.md says which file covers what and how to keep them current. Read this before changing js/builds.js.

- Builds, a tab before Trades (`#builds`, `viewBuilds`; Dec 12, 2026, the owner's pick from a list of ideas): head-to-head category leagues only
  (`tabList` in render.js leaves it out of points and roto leagues; hockey's and football's `soonTabs` have it). Not in the sandbox or past seasons; a
  league before its draft gets `viewPreDraft`.
- `buildModel` (memoized on rosters, data day, basis, categories and your team): each team's core is `teamCore` (views.js, shared with the team
  card's By category, so the two agree: best `state.slots.length` by `seasonTotal`, injured reserve out) on the latest rosters (`tradeSide`, as
  Trades). A category's strength T is the core's `catWins` added up per game; A beats B in it with chance Φ(`WEEK_GAMES` × (T_A − T_B) ÷ 0.4)
  (`catWins` is a game's change to the win chance in an even matchup, so this is the same model's scale). Each cell (`P`) is that chance averaged
  over the other teams; `E`, the Cats column, their sum. Equal games for every team: a build, not a schedule. Punts: under `BUILD_PUNT` (15%),
  listed under the team's name. Each category's P over the teams adds to half the teams (a test checks).
- Trade fits (`M.fits`, your team only): every 1-for-1 swap of non-IR players with each team, both cores picked again, both teams' E worked out
  again (the other team's new T included). Kept when both gain `BUILD_GAIN` (0.02 categories a week: 0.1 found none in the owner's league, whose best swaps add 0.03-0.07 to each side, checked Dec 12, 2026); up to `BUILD_IDEAS` (3) a team, ranked by
  the smaller gain, no player twice; teams by their best. About 0.1 s on the owner's league, once per roster change. Open in Trades
  (`build-trade`) sets `ui.tradeLink` as a shared trade's link would and goes to `#trade` (`applyTradeLink`).

## Rules settled with the owner (keep them)
- No verdict on whether a trade is fair (the Trades rule): Trade fits says how a swap fits each build, each side's gain in numbers. A test checks
  the words.
