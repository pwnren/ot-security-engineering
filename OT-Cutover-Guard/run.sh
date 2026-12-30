#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
GO_CMD=""
if command -v go >/dev/null && go version 2>/dev/null | grep -q '^go version go'; then GO_CMD="$(command -v go)"; fi
if [[ -z "$GO_CMD" ]]; then
    for candidate in /usr/local/go/bin/go /usr/lib/go*/bin/go; do
        if [[ -x "$candidate" ]] && "$candidate" version 2>/dev/null | grep -q '^go version go'; then GO_CMD="$candidate"; break; fi
    done
fi
if [[ -z "$GO_CMD" ]]; then echo "Go compiler not found. Run ./install-debian.sh or install Go 1.20+." >&2; exit 1; fi
mkdir -p bin
"$GO_CMD" build -trimpath -o bin/ot-cutover-guard .
exec ./bin/ot-cutover-guard "$@"
