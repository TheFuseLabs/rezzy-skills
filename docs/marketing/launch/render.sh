#!/bin/sh
set -eu
cd "$(dirname "$0")"
profile=$(mktemp -d "$PWD/.render.XXXXXX")
trap 'rm -rf "$profile"' EXIT
export_design() {
  "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless --disable-gpu --disable-background-networking --no-first-run --user-data-dir="$profile" --window-size="$2" --hide-scrollbars --virtual-time-budget=1500 --screenshot="$PWD/$1.png" "file://$PWD/${3:-$1}.html"
}
export_design github-social 1280,640
export_design readme 1280,440 github-social
export_design comparison 1600,1080
