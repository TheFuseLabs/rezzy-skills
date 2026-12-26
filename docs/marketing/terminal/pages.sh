#!/bin/sh
set -eu
cd "$(dirname "$0")/pages"
for kind in resume cover-letter; do
  TMPDIR="$PWD" node ../../../../skills/rezzy/scripts/build.mjs --source "$kind.tex" \
    --kind "$kind" --pages 1 --expect 'Maya Chen' --expect 'maya.chen@example.com' \
    --expect 'Maple Transit' --check
  tectonic --untrusted --only-cached "$kind.tex"
  pdftoppm -singlefile -scale-to 1800 -png "$kind.pdf" "$kind"
done
