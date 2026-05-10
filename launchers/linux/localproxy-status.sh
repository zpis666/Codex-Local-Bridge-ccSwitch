#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/../../package.json" && -d "$SCRIPT_DIR/../../src" ]]; then
  ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
else
  ROOT_DIR="$SCRIPT_DIR"
fi
PID_FILE="$ROOT_DIR/data/localproxy.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "Status: stopped"
  exit 0
fi

PID="$(cat "$PID_FILE")"
if kill -0 "$PID" >/dev/null 2>&1; then
  echo "Status: running"
  echo "PID: $PID"
  echo "Panel: http://127.0.0.1:15721"
else
  echo "Status: stale pid file"
fi
