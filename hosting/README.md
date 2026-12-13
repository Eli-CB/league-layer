# League Layer's site on Cloudflare

Since Nov 21, 2026 leaguelayer.com is served by Cloudflare: a Worker with only static assets, `leaguelayer-site`
(`wrangler.toml` here), on the same account as the domain and the API Worker (`worker/`). Why it left GitHub Pages: no
bandwidth limit (Pages' soft 100 GB a month was ~2,000 visits a day), and a file is marked by its contents, so after a
deploy an unchanged file (the 740 KB photo sheet, the fonts, finished months) answers "not modified" instead of coming
again: Pages re-sent every file after each of its 15-30 deploys a day. `_headers` here keeps the code (`?v=<build>`) in
the browser for good. Requests for its files are free and count nowhere; only the home page runs a script (Link previews).

The site workflow's deploy job publishes it on every run (`npx wrangler deploy` there, with the `CLOUDFLARE_API_TOKEN`
secret and the `CLOUDFLARE_ACCOUNT_ID` repository variable; only that step sees the token). Claude never runs wrangler for it.

## How leaguelayer.com reaches it

A route, `leaguelayer.com/*` (in `wrangler.toml`, set by each deploy), on the name's four `A` records, which are
**Proxied**. The records still hold GitHub Pages' addresses (185.199.108.153, .109, .110, .111), but Cloudflare never
reaches them: the route answers every address. Not a Custom Domain: Cloudflare wouldn't attach one while those records
held the name, and deleting them first leaves a gap resolvers may remember 30 minutes. The zone's **Always Use HTTPS**
is on (SSL/TLS, Edge Certificates), turned on with the move: GitHub Pages had sent `http://` to `https://` itself.

**Going back**: turn the four records' proxy off (DNS only), and GitHub Pages serves the name again, with its copy from
its last deploy (Nov 21, 2026): the deploy steps for it would need putting back in site.yml (git history).

## www.leaguelayer.com

A Cloudflare redirect rule (Rules, Redirect Rules; the owner's, Nov 21, 2026): `https://www.leaguelayer.com/*` to
`https://leaguelayer.com/${1}`, 301, query string kept, on the `www` CNAME, now **Proxied** (its target,
`eli-cb.github.io`, is never reached). `http://www` goes to `https://www` first (Always Use HTTPS), then the rule.
Before it, `https://www` failed: GitHub showed its own `*.github.io` certificate there.

GitHub Pages stays published with its custom domain set (its settings say the DNS check failed: leave it): the old
eli-cb.github.io/courtside-manager/ links still redirect to leaguelayer.com through it.

## The token

Made Nov 21, 2026 from the **Edit Cloudflare Workers** template (https://dash.cloudflare.com/profile/api-tokens; the
page has no "Account Resources" section any more: each permission policy has its own resource dropdown, and the
defaults do). It must keep Workers Scripts and the zone's Workers Routes permission (the route). If it expires or is
deleted, every deploy fails at "Publish to Cloudflare" and the site stays as it was: make a new one the same way and
replace the repository secret `CLOUDFLARE_API_TOKEN` (GitHub, Settings, Secrets and variables, Actions).

## Link previews

Chat apps draw a card for a pasted link from the page's `og:` tags, and never run its code, so index.html's tags are the
same for every address. `preview.js` (the `main` in `wrangler.toml`, since Dec 12, 2026) rewrites them for a shared league
link (`?league=<id>`, from the Recap, Trades, Trends and the Draft Recap's Share): the card's title names the league and
what the link opens ("Period 7 recap: Keepers and Creepers"), and its own address is `og:url` (the home page's there made
some apps show the home page's card). The picture stays `icons/og.png`. It runs for `/` alone (`run_worker_first`), so
every other file is still free; each home-page visit counts as a Worker request (Workers Paid includes 10 million a month).

- Only previewers get the rewrite (no `Sec-Fetch-Dest`, which every browser opening a page sends, or a bot's name): a
  person's visit is the file at once. A league's name comes from Fantrax, Sleeper or ESPN (basketball's season, then
  football's) and is kept a day in Cloudflare's cache (a miss an hour); a site that takes over 2.5 s gives the card
  without the name. Yahoo's leagues are private: no name. Its requests send a user-agent: a Worker's fetch has none by
  default, and Fantrax answers that with 403 (every Fantrax card came without its name on the first deploy). These cards add `noindex`, so search keeps showing the home page.
- What a link opens is read from after `?` only (the `#` part never reaches a server): `period` a recap, `awards` the
  Awards, `from`+`to` a trade, `trend` Trends, nothing else the draft (`draftUrl`). A new kind of share link adds its line in `previewText`.
- Check after a deploy: paste a recap link into Discord or a chat, or `curl -A Discordbot "https://leaguelayer.com/?league=my19c8mwmoipvhon&period=1" | grep og:title`.
  Tests: tests/worker.test.js (Cloudflare's HTMLRewriter isn't in Node: a stand-in there records what each tag is set to).
