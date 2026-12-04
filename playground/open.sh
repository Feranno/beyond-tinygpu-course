#!/bin/bash
# Open the SV Playground. If it's already running, this only opens the browser.
cd "$(dirname "$0")/.." || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"   # apps don't get your terminal's PATH
url="http://127.0.0.1:${PORT:-8765}"
if curl -s -m 2 "$url" | grep -q "SV Playground"; then
  open "$url"
else
  nohup make playground >"${TMPDIR:-/tmp}/sv-playground.log" 2>&1 </dev/null &   # opens the browser itself
fi
