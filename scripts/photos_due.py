"""Whether a sport's headshots are due a rebuild: prints yes or no (refresh_images.sh).

Each rebuild is up to 1 MB more in the repo's history and for every returning visitor, so once a week at most
(hockey's call-ups set off 11 in 30 days, Dec 2026):
  python scripts/photos_due.py data/nhl
"""
import datetime
import json
import os
import sys

NEW_PLAYERS = 5    # more than this many not looked for yet...
NEW_DAYS = 7       # ...rebuild, once the last one is this old
ALL_DAYS = 30      # whoever is missing, look for everyone again (new photos, trades, players who had none)


def photos_due(players, saved, today):
    """players: the ids in players.json; saved: images.json ({} if there is none); today: a UTC date"""
    built = saved.get('built')
    if not built:
        return True
    age = (today - datetime.date.fromisoformat(built)).days
    new = len(set(players) - set(saved['ids']) - set(saved.get('none', [])))
    return age >= ALL_DAYS or (age >= NEW_DAYS and new > NEW_PLAYERS)


def main(data):
    with open(os.path.join(data, 'players.json'), encoding='utf-8') as f:
        players = [p['id'] for p in json.load(f)['players']]
    saved, index = {}, os.path.join(data, 'images.json')
    if os.path.exists(index):
        with open(index, encoding='utf-8') as f:
            saved = json.load(f)
    print('yes' if photos_due(players, saved, datetime.datetime.now(datetime.timezone.utc).date()) else 'no')


if __name__ == '__main__':
    main(sys.argv[1])
