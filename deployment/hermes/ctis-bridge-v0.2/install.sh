#!/usr/bin/env bash
set -euo pipefail

if [[ "${1:-}" != "--replace" && "$#" -ne 0 ]]; then
  printf 'Usage: %s [--replace]\n' "$0" >&2
  exit 2
fi

source_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
plugin_root="$HOME/.hermes/plugins"
target="$plugin_root/ctis-bridge"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
staging="$plugin_root/.ctis-bridge-v02-staging-$stamp"
backup="$plugin_root/ctis-bridge.backup-$stamp"

command -v hermes >/dev/null 2>&1 || {
  printf 'Hermes CLI is required in this account; install was not attempted.\n' >&2
  exit 1
}
if [[ ( -e "$target" || -L "$target" ) && "${1:-}" != "--replace" ]]; then
  printf 'Existing plugin preserved. Re-run with --replace after reviewing the v0.1 callback compatibility notes.\n' >&2
  exit 1
fi
if [[ -e "$target" || -L "$target" ]]; then
  if [[ ! -d "$target" || -L "$target" || -e "$backup" ]]; then
    printf 'Existing plugin or backup path is not safe to replace.\n' >&2
    exit 1
  fi
fi
mkdir -p -- "$plugin_root"

python3 "$source_dir/configure.py"
mkdir -m 700 -- "$staging"
cp -a -- "$source_dir/plugin.yaml" "$source_dir/__init__.py" "$staging/"

if [[ -e "$target" || -L "$target" ]]; then
  cp -a -- "$target" "$backup"
  mv -- "$target" "$plugin_root/ctis-bridge.previous-$stamp"
  printf 'Existing plugin backup: %s\n' "$backup"
fi

mv -- "$staging" "$target"
printf 'Installed plugin files at %s; Hermes gateway was not restarted or enabled.\n' "$target"
printf 'Review with: hermes plugins doctor %s\n' "$target"
printf 'After review, enable the existing plugin entry and perform a controlled gateway restart.\n'
