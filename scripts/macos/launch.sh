#!/bin/bash
# Learn Music — one-click launcher.
# Starts the local server (python3 server.py 8080) if it is not already
# running, waits until it answers HTTP 200, then opens it in the browser.
#
# Used by "Learn Music.app" (Dock / Applications / Desktop shortcut) and can be
# run directly:  bash scripts/macos/launch.sh   [--stop]
set -u

REPO_DIR="${LEARN_MUSIC_REPO:-$(cd "$(dirname "$0")/../.." 2>/dev/null && pwd)}"
PORT="${LEARN_MUSIC_PORT:-8080}"
URL="http://localhost:${PORT}/"
PYTHON="/usr/bin/python3"
LOG_DIR="$HOME/Library/Logs/LearnMusic"
LOG_FILE="$LOG_DIR/server.log"

# Apps launched from Finder/Dock get a minimal PATH.
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin:/opt/homebrew/bin:$PATH"

notify() {
  /usr/bin/osascript -e "display notification \"$1\" with title \"Learn Music\"" >/dev/null 2>&1 || true
}

fail() {
  /usr/bin/osascript -e "display dialog \"$1\" with title \"Learn Music\" buttons {\"OK\"} default button 1 with icon caution" >/dev/null 2>&1 || echo "Learn Music: $1" >&2
  exit 1
}

server_pids() {
  /usr/sbin/lsof -nP -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null
}

server_ok() {
  "$PYTHON" - "$URL" <<'PY' >/dev/null 2>&1
import sys, urllib.request
try:
    with urllib.request.urlopen(sys.argv[1], timeout=1.5) as r:
        sys.exit(0 if r.status == 200 else 1)
except Exception:
    sys.exit(1)
PY
}

if [ "${1:-}" = "--stop" ]; then
  pids="$(server_pids)"
  if [ -n "$pids" ]; then
    kill $pids 2>/dev/null
    notify "Server on port $PORT stopped."
  else
    notify "Server is not running."
  fi
  exit 0
fi

[ -f "$REPO_DIR/server.py" ] || fail "Could not find server.py in $REPO_DIR"

if ! server_ok; then
  if [ -n "$(server_pids)" ]; then
    fail "Port $PORT is already in use by another program. Free it and try again."
  fi
  mkdir -p "$LOG_DIR"
  {
    echo ""
    echo "=== $(date '+%Y-%m-%d %H:%M:%S') starting Learn Music server on :$PORT ==="
  } >> "$LOG_FILE"
  cd "$REPO_DIR" || fail "Cannot cd into $REPO_DIR"
  nohup "$PYTHON" -u server.py "$PORT" >> "$LOG_FILE" 2>&1 < /dev/null &
  disown 2>/dev/null || true

  # Wait up to ~15 s for the server to come up.
  for _ in $(seq 1 60); do
    server_ok && break
    sleep 0.25
  done
  server_ok || fail "Server did not start. See log: $LOG_FILE"
  notify "Server started on port $PORT."
fi

/usr/bin/open "$URL"
