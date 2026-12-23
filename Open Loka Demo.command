#!/bin/zsh
set -eu
cd "${0:A:h}"
if [[ -x "./打开切片交易所.command" && -f "../loka-growth/desk.py" ]]; then
  exec ./打开切片交易所.command --valuation
fi
url='http://127.0.0.1:4876/?rank=valuation'
is_loka_running() {
  curl -fsS --max-time 2 'http://127.0.0.1:4876/institution.html' 2>/dev/null | grep -q 'Institutional investing'
}
if is_loka_running; then
  open "$url"
  exit
fi
if ! command -v node >/dev/null; then
  export PATH="/Applications/ChatGPT.app/Contents/Resources:$PATH"
fi
if ! node -e "require('node:sqlite')" >/dev/null 2>&1; then
  echo 'This demo requires Node with built-in SQLite support.'
  exit 1
fi
( for attempt in {1..20}; do
    if is_loka_running; then open "$url"; exit; fi
    sleep 0.4
  done ) &
exec python3 server.py
