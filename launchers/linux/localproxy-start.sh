#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/../../package.json" && -d "$SCRIPT_DIR/../../src" ]]; then
  ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
else
  ROOT_DIR="$SCRIPT_DIR"
fi
DATA_DIR="$ROOT_DIR/data"
PID_FILE="$DATA_DIR/localproxy.pid"
OUT_LOG="$DATA_DIR/localproxy.out.log"
ERR_LOG="$DATA_DIR/localproxy.err.log"

cd "$ROOT_DIR"
mkdir -p "$DATA_DIR"

if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE")"
  if kill -0 "$OLD_PID" >/dev/null 2>&1; then
    echo "LocalProxy is already running. PID: $OLD_PID"
    echo "Panel: http://127.0.0.1:15721"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Please install Node.js 20+ first."
  exit 1
fi

if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
  echo "[LocalProxy] Installing dependencies..."
  npm install
fi

echo "[LocalProxy] Building project..."
npm run build

echo "[LocalProxy] Starting service..."
nohup node dist/index.js >>"$OUT_LOG" 2>>"$ERR_LOG" &
NEW_PID=$!
echo "$NEW_PID" >"$PID_FILE"

sleep 2
if kill -0 "$NEW_PID" >/dev/null 2>&1; then
  echo "LocalProxy started."
  echo "PID: $NEW_PID"
  echo "Panel: http://127.0.0.1:15721"
  echo "Logs:"
  echo "  stdout: $OUT_LOG"
  echo "  stderr: $ERR_LOG"
  echo "  jsonl : $DATA_DIR/logs.jsonl"
else
  echo "LocalProxy failed to start. Check logs:"
  echo "  $OUT_LOG"
  echo "  $ERR_LOG"
  exit 1
fi
