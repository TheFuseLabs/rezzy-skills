#!/bin/sh
set -eu
cd "$(dirname "$0")"
profile=$(mktemp -d "$PWD/.render.XXXXXX")
trap 'rm -rf "$profile"' EXIT
export_design() {
  "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless --disable-gpu --disable-background-networking --no-first-run --user-data-dir="$profile" --window-size="$2" --hide-scrollbars --virtual-time-budget=1500 --screenshot="$PWD/$1.png" "file://$PWD/$1.html"
}
export_design github-social 1280,640
