#!/usr/bin/env bash
# The daily job's headshots step, for one sport: rebuild when asked, or when photos_due.py says so (once a week at
# most for new players, every 30 days for everyone).
#   scripts/refresh_images.sh [nhl|nfl] [true to force]
set -euo pipefail
sport="${1:-}"
force="${2:-false}"

due=$(python scripts/photos_due.py "data${sport:+/$sport}" | tr -d '\r')
echo "${sport:-nba}: headshots due: $due"
if [ "$force" = "true" ] || [ "$due" = "yes" ]; then
  python -m pip install --quiet pillow
  python scripts/build_images.py $sport
else
  echo "Skipping images today"
fi
