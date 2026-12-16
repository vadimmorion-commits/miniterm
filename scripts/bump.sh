#!/bin/sh
# Bump the version everywhere it lives: tauri.conf.json, package.json, Cargo.toml, Cargo.lock.
#   sh scripts/bump.sh patch      0.5.0 -> 0.5.1   (every commit; done by .githooks/pre-commit)
#   sh scripts/bump.sh minor      0.5.7 -> 0.6.0   (a big change: run it yourself before committing)
#   sh scripts/bump.sh major      0.5.7 -> 1.0.0
#   sh scripts/bump.sh set 0.5.0
set -e
cd "$(dirname "$0")/.."
cur=$(sed -n 's/^version = "\([^"]*\)".*/\1/p' src-tauri/Cargo.toml | head -n1)
IFS=. read -r a b c <<EOV
$cur
EOV
case "$1" in
  major) new="$((a + 1)).0.0" ;;
  minor) new="$a.$((b + 1)).0" ;;
  set) new="$2" ;;
  *) new="$a.$b.$((c + 1))" ;;
esac
sed -i '0,/^version = "[^"]*"/s//version = "'"$new"'"/' src-tauri/Cargo.toml
sed -i '0,/"version": *"[^"]*"/s//"version": "'"$new"'"/' src-tauri/tauri.conf.json package.json
sed -i '/^name = "miniterm"$/{n;s/^version = "[^"]*"/version = "'"$new"'"/}' src-tauri/Cargo.lock
echo "$cur -> $new"
