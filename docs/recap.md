# The Recap and share pictures: js/recap.js, js/share.js

Part of the repo's notes: CLAUDE.md says which file covers what and how to keep them current. Read this before changing js/recap.js or js/share.js.

- recap: Recap tab: a finished period across the league, "period" in all its words, never "week" (the owner's ask, Nov 20, 2026; a test checks the tab and its (i)) (Player/Best game, Worst period (worst per game, 2+ G), Worst game, Street clothes (most games missed while starting), with full lines in the league's cats,
  bench regret (no Best / Worst period card: the owner's ask, Nov 28, 2026); points leagues add Carried (biggest share of a team's points, 20%+), Tough luck / Lucky win (best losing / worst winning score, on the wrong side of the middle) (the Nail-biter, a points league's closest final, gave way to Closest win, Nov 28, 2026); hockey Hat trick, football Defense of the period; then every final, the week's top and bottom team's all-play record by its name, green / red (no Best / Worst badges since Nov 28, 2026), in the picture too (`X.rank`, `recapMark`/`recapMarkTip`: most/fewest points in points leagues, best/worst all-play record in category leagues; a tie marks each)) from `benchSwaps` on the shared `pastWeeksOf` data. No emoji anywhere in the recap, tab, picture or text, and the tab's cards are laid out as the picture's, titled Period N recap, every player his round photo on the right, as the other cards' faces (the owner's asks, Nov 2026: `standoutCard`, the Draft Recap's too, and the picture's: no cutouts in the Recap's or the Draft Recap's picture, but Combined's two lead cards), a player's card kept short (the owner's ask, Nov 2026): his name with one initial (`shortName`) and his fantasy team on one line, a week's "4 G, per game" beside the award, no NBA team or positions, his line without minutes and a week's percentages without makes/attempts (`cardTiles`; the share text keeps the full line); Share (`shareWith`/`sharePopup`/`shareText` and the pictures in share.js, also the Draft Recap's, a team's draft and a trade's: `recapShare`, `draftShare`, `draftTeamShare`, `tradeShare`; the button `shareBtn`, a spinner in it while the picture is drawn (the owner's ask); the picture `shareCanvas`, every picture drawn with `sharePad`: every player his round photo from the sheet (`photo`, as the page's `headshot`: the team's logo behind it, never the old two-color team ring, the owner's ask, Nov 2026); only a trade's picture still stands each player on his NBA team's color (`panel`, `teamTint` in core.js) as his cutout, ESPN's by `espn` id (`shotImg`: NBA.com's can't go on a canvas, its server sends no CORS header; the round photo where ESPN has none), every player alike beside his photo, his numbers bold (`lineTiles`, which `fullLine` is built from); kept short, the owner's asks: no larger card for the first player, the recap's top "Period N Recap" and the league, no dates, Inter as on the page) opens a popup with the
  recap as a picture (`recapCanvas`: 1080 px PNG on a canvas, headshots from the sheet `IMG.sheet`; Share image / Copy image / Save
  image) or the text: the standouts + a link `?league=<id>&period=<n>#recap` (links shared before Nov 20, 2026 say `&week=`, still read: `openSharedLink` connects the league, asks for the team, then shows it).
  Fantrax, Sleeper and ESPN basketball (`hasWeekLineups`; the Live tab doesn't point to it, Nov 2026).
- The period's best player's award is "Best period" (was Player of the period; the owner's ask, Nov 28, 2026), beside "Worst period".
- Three views (the owner's ask, Nov 28, 2026), `RECAP_VIEWS` + `ui.recapView`: Combined (the highlights, the owner's picks, Nov 28, 2026: the Best period beside the Worst period as lead cards, the
  player card's big photo, his team after his name and the next four's small ones stacked right of the award on a desktop (the words no
  taller than the photo, the owner's ask; at the bottom on a phone), a tip each (`standoutLead`, `recapNext`; in the picture his ESPN cutout on
  his team's colors, `panel`: the owner's ask, which lifts the no-cutouts rule for these two), the Best game beside the Worst game,
  Bench regret, Closest win; the best and worst team as their all-play record by the name in the results,
  green / red, page and picture: `recapRecord`; `recapRows` lays out every view, `rowsHtml` draws it), Players
  (Best period, Worst period, Best game, Worst game, Above / Below his average: furthest from his season's value a game, this season's alone, 2+ games, not the
  Best period or Worst period again; the best starter at each of `SPORT.recapPos`, after the Best period, no one twice),
  Fantasy teams (Bench regret, Street clothes, Closest win: any margin; a category league's fewest categories apart, then its tightest category won, each gap against that
  category's spread across the league that period, named in an aside: the owner's ask, Nov 28, 2026; Category king, category leagues:
  the biggest lead over the next team in one category, against its spread, the owner's pick; then a points
  league's Carried / Tough luck / Lucky win). `recapItems(X, view)` names each award once (`make`); Share, the picture and the link
  (`&view=`) follow the view; the Players view has no results, on the tab or in the picture.
- The Players view's layout is the owner's pick of four mocks (Nov 28, 2026, "C"): each best beside its worst (`recapPlayerRows`: pairs, a
  side left empty when the league has no such award), cards with his stat line and no value (`standoutHalf`, the owner's ask: VAL took the
  room; as the lead card with the small photo: award, name with his team after it, stats under, all from the top (the owner's
  ask, Nov 28, 2026; it replaced stats right of the name); on a phone all stacked: too narrow; above / below his average lead with how far), the positions in one card, a column each in one row (phones too), each position in its
  color and no number (`standoutPositions`); side by side on a phone too. Basketball's positions: PG, SG, SF, PF, C on a
  desktop and in the picture and text, G / F / C on a phone (`recapPosPhone`, the owner's ask: both cards drawn, CSS shows one; an award's last word is its position).
  Hockey's: F, D and G (the owner's ask, Dec 1, 2026: Best G took the place of a separate Goalie of the period card).
  A starter counts at the lineup spot he filled that period (the owner's ask, Nov 28, 2026: Towns in the C spot isn't a PF): a PG spot PG
  only, a broad one (G, F, Flx) the positions he's eligible for in it (`countsAt`); Fantrax's spots only (Sleeper, ESPN: every eligible position). The picture draws the same rows (`shareCanvas`'s
  `pair` / `pos` rows; a pair's card as a header row, small photo beside the name and the stat line full width under it: the owner's pick of
  four mocks, Nov 28, 2026, against the empty space around a big photo).
- Top games (Dec 6, 2026, the owner's ask, from a stat graphic posted on X): a fourth view, `RECAP_VIEWS` 'games' (not football's: `recapViews`), the
  period's 10 best games by starters (`X.top`, from `single`: each game's `date` and NBA `team` that day), a tall column each in his NBA team's two colors
  (`topGamesHtml`, `.tg-*` in styles.css; the picture `topGamesCanvas` in share.js, the top 8, as wide as its columns: `sharePad`'s `wide`): place and date, round photo,
  name, fantasy team, opponent (`gameVs`, from the schedule: none in a past season), team logo, then the colors streaming down as far as the game reached
  against the best one (`gameReach`: the row reads as bars), his value and the league's stats stacked at the bottom (`gameNums`). The tab's row scrolls sideways.
  No Results card, and Team names Show / Hide in its share, as the Players view (`playersOnly`).
- Every share picture's top (`sharePad`'s `top`): the orange kicker with the league's name small beside it, no big title (the owner's ask, Nov 30, 2026).
- Team names Show / Hide in the share popup, the Players view alone (`canHide`; the other views name teams in their awards and results): Hide
  (for posting outside the league, as the owner does on X, Nov 30, 2026) draws no league or fantasy team names (`anon`), and nothing naming the
  league goes with it: no Copy text and link, the share sheet gets the picture alone, the file `period-N-players.png` (`anonFile`). Kept for the visit (`ui.shareAnon`).
- The sandbox's Recap (docs/sandbox.md) reuses these pieces: `recapItems` reads `X.week` (Best / Worst week, not period) and `X.mine` (My team's best), `recapNext` reads `X[k + 'Next']` for any award (above / below: how far, a game), a lead card leads with `short` (how far) as the half card does, a player on no team (`tid` null) is his name alone in the text and tips, and a pair with `even` (two bests) draws its right side unmuted in the picture.
