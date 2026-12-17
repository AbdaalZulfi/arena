#!/usr/bin/env bash
# Every deploy from main raises the app version (PLAN.md 13). app.json keeps MAJOR.MINOR, raised by
# hand for a big release; the last number counts the merges into main since that change: the merge
# that brings a new MAJOR.MINOR ships as .0, the next as .1. Run from the repo root on a full clone
# (actions/checkout with fetch-depth: 0); it rewrites app.json in the CI checkout only, never commits.
set -euo pipefail

app=apps/mobile/app.json
current=$(node -p "require('./$app').expo.version")
base_version=${current%.*}

# The commit that last changed the version line; everything after it on main counts.
base=$(git log -1 --format=%H -G'"version":' -- "$app")

merges=0
for c in $(git rev-list --first-parent HEAD); do
  git merge-base --is-ancestor "$base" "$c" || break
  merges=$((merges + 1))
done
patch=$(( merges > 0 ? merges - 1 : 0 ))

version="$base_version.$patch"
VERSION="$version" APP="$app" node -e '
  const fs = require("fs");
  const json = JSON.parse(fs.readFileSync(process.env.APP, "utf8"));
  json.expo.version = process.env.VERSION;
  fs.writeFileSync(process.env.APP, JSON.stringify(json, null, 2) + "\n");
'
echo "Version $version"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "Version $version" >> "$GITHUB_STEP_SUMMARY"; fi
