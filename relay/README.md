# The Fantrax relay

`index.js`: the server that asks Fantrax's API for the site's pages, the daily job and the link previews (what it answers and
keeps: the comments there; why: docs/fantrax.md). It runs on Railway, on the owner's Pro plan ($20/month, taken for the fixed
IPs), as a Railway Function: one file on Bun, no build. https://fantrax-relay-production-52907a3b.up.railway.app, `/health` says whether it has its
key and how much it asked and shared since it started.

- Project `league-layer-relay` (787dbe5d-e9f8-4254-8573-0520106eda66), environment production (0eaacf66-db9f-47cd-a602-82af8e06fc3b),
  service `fantrax-relay` (bce1c1be-950d-4fbc-9eab-1997ab9b241d), capped at 1 CPU and 1 GB.
- **Fixed IPs**, registered with Fantrax: 162.220.232.250, 152.55.176.240, 152.55.177.181. Turning Static IPs off or moving the service from
  US West changes them, and the key stops working until Fantrax registers the new ones. Other Railway customers may share them.
- **The key** is the service's `FANTRAX_API_KEY` variable: the owner's to set (Railway, the service, Variables), never in the repo, a log or a
  reply. A saved variable waits as a staged change until it's deployed.
- **Deploying**: pushing to main doesn't. A change here goes live by replacing the function's code with the whole of `index.js` (Railway's
  connector, `update-function-source-code`), after `node --test tests/fantrax.test.js`; its memory starts empty. Deploy it before a page that needs it.
- One copy only (1 replica): what it keeps and its pace are in its memory.
- A new address for it goes in `FX_API` (js/fantrax.js), index.html's Content-Security-Policy, `FX` (scripts/update_data.py), hosting/preview.js and the capture scripts.
