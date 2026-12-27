#!/usr/bin/env bash
# Run from a clean checkout, with the directory of release ZIPs as the argument.
set -euo pipefail
dist=${1:?Pass the release directory}
version=$(node tools/release.ts version)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT

for target in standalone claude codex cursor; do
  expected="$scratch/$target/expected"
  actual="$scratch/$target/actual"
  mkdir -p "$expected" "$actual"
  if [[ $target == standalone ]]; then
    file="rezzy-$version.zip"
    cp -R skills/rezzy "$expected/rezzy"
    cp LICENSE "$expected/rezzy/"
  else
    file="rezzy-$target-$version.zip"
    mkdir -p "$expected/skills" "$expected/.$target-plugin"
    cp -R skills/rezzy "$expected/skills/"
    cp ".$target-plugin/plugin.json" "$expected/.$target-plugin/"
    cp LICENSE "$expected/"
    if [[ $target == codex ]]; then
      cp -R assets "$expected/"
    else
      mkdir -p "$expected/agents"
      cp agents/*.md "$expected/agents/"
    fi
  fi
  unzip -q "$dist/$file" -d "$actual"
  diff -qr "$expected" "$actual"
  echo "$file" >> "$scratch/names"
done

# Require exactly one checksum for each of the four expected archives.
sort "$scratch/names" > "$scratch/expected"
awk '{print $2}' "$dist/SHA256SUMS" | sort | diff - "$scratch/expected"
(cd "$dist" && shasum -a 256 --check SHA256SUMS)
