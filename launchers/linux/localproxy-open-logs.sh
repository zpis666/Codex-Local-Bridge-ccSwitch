#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/../../package.json" && -d "$SCRIPT_DIR/../../src" ]]; then
  ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
else
  ROOT_DIR="$SCRIPT_DIR"
fi
DATA_DIR="$ROOT_DIR/data"

mkdir -p "$DATA_DIR"

echo "Log folder:"
echo "$DATA_DIR"

if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$DATA_DIR" >/dev/null 2>&1 &
  exit 0
fi

echo "xdg-open not found."
echo "Open this folder manually:"
echo "$DATA_DIR"
