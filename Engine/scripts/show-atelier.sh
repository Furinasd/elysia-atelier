#!/bin/bash
set -euo pipefail
. "$(cd "$(dirname "$0")" && pwd -P)/common-macos.sh"
prepare_runtime
owner_running || exit 1
[ "$(/usr/bin/plutil -extract skinVersion raw -o - "$STATE_ROOT/state.json")" = "$SKIN_VERSION" ] || exit 1
/usr/bin/lockf -k -t 3 "$STATE_ROOT/pipe-control.lock" /usr/bin/env -i HOME="$HOME" PATH="$PATH" \
  "$NODE" "$SCRIPT_DIR/show-atelier.mjs"
