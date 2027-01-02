#!/usr/bin/env bash
set -eu
cd "$(dirname "$(realpath "$0")")"
if [[ ! -f dist/overlay.html || ! -f dist-electron/main/main.js ]]; then
  echo 'Сначала выполните npm ci и npm run build в каталоге проекта.' >&2
  exit 1
fi
export ELECTRON_RENDERER_MODE=production
exec "${ELECTRON_BIN:-./node_modules/.bin/electron}" --class=poe2-act-companion-overlay . "$@"
