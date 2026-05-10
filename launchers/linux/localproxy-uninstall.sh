#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/../../package.json" && -d "$SCRIPT_DIR/../../src" ]]; then
  ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
else
  ROOT_DIR="$SCRIPT_DIR"
fi
DATA_DIR="$ROOT_DIR/data"
NODE_MODULES_DIR="$ROOT_DIR/node_modules"
DIST_DIR="$ROOT_DIR/dist"

echo "This will stop LocalProxy and remove runtime data."
echo "Project directory: $ROOT_DIR"
echo ""
read -r -p "Continue? [y/N] " ANSWER

if [[ ! "$ANSWER" =~ ^[Yy]$ ]]; then
  echo "Cancelled."
  exit 0
fi

if [[ -f "$DATA_DIR/localproxy.pid" ]]; then
  "$SCRIPT_DIR/localproxy-stop.sh" || true
fi

rm -rf "$DATA_DIR"
rm -rf "$NODE_MODULES_DIR"
rm -rf "$DIST_DIR"

echo "LocalProxy runtime files have been removed."
echo "If you also want a full delete, remove this whole folder:"
echo "  $ROOT_DIR"
echo ""
echo "Reminder:"
echo "  1. Remove localproxy from ~/.codex/config.toml if you added it."
echo "  2. Remove the custom provider from cc-switch if you added it."
