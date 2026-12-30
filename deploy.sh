#!/bin/bash
# Per-project GitHub Pages deploy for Something's Up.
set -e
cd "$(dirname "$0")"
URL="https://happydestiny79.github.io/somethings-up/"
MSG="${*:-Update site}"

if ! git diff --quiet HEAD -- || [ -n "$(git ls-files --others --exclude-standard)" ]; then
  git add -A
  git commit -m "$MSG"
else
  echo "nothing to commit"
fi
git pull --rebase --autostash -q origin main || true
git push -q origin main
echo "pushed: $(git log --oneline -1)"
echo "live:   $URL (~30-60s to rebuild)"
