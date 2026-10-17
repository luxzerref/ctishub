#!/usr/bin/env bash
set -euo pipefail

plugin_root="$HOME/.hermes/plugins"
target="$plugin_root/ctis-bridge"
backup="${1:-}"

if [[ -z "$backup" ]]; then
  printf 'Usage: %s /home/octi/.hermes/plugins/ctis-bridge.backup-TIMESTAMP\n' "$0" >&2
  exit 2
fi
case "$backup" in
  "$plugin_root"/ctis-bridge.backup-*) ;;
  *)
    printf 'Backup must be a named ctis-bridge.backup-* directory under %s\n' "$plugin_root" >&2
    exit 2
    ;;
esac
if [[ ! -d "$backup" || -L "$backup" ]]; then
  printf 'The selected backup is not a regular plugin directory.\n' >&2
  exit 1
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
preserved="$plugin_root/ctis-bridge.rolled-back-$stamp"
if [[ -e "$target" ]]; then
  mv -- "$target" "$preserved"
fi
cp -a -- "$backup" "$target"
printf 'Restored plugin from the selected backup. Current v0.2 files preserved at %s.\n' "$preserved"
printf 'Restart the Hermes gateway only after reviewing the restored plugin state.\n'
