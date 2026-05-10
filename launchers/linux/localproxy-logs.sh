#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/../../package.json" && -d "$SCRIPT_DIR/../../src" ]]; then
  ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
else
  ROOT_DIR="$SCRIPT_DIR"
fi
DATA_DIR="$ROOT_DIR/data"
OUT_LOG="$DATA_DIR/localproxy.out.log"
ERR_LOG="$DATA_DIR/localproxy.err.log"
JSON_LOG="$DATA_DIR/logs.jsonl"

mkdir -p "$DATA_DIR"
touch "$OUT_LOG" "$ERR_LOG" "$JSON_LOG"

echo "Watching logs..."
echo "stdout: $OUT_LOG"
echo "stderr: $ERR_LOG"
echo "jsonl : $JSON_LOG"
echo ""

tail -n 80 -F "$OUT_LOG" "$ERR_LOG" "$JSON_LOG"
