#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
launch=1
case "${1:-}" in
    --no-launch) launch=0 ;;
    "") ;;
    *) echo "Usage: $0 [--no-launch]" >&2; exit 2 ;;
esac
if [[ "$EUID" == 0 ]]; then
    echo "Run this installer as your regular desktop user; it uses sudo only for apt." >&2
    exit 1
fi
if ! command -v go >/dev/null || ! go version 2>/dev/null | grep -q '^go version go'; then
    sudo apt update
    sudo apt install -y golang-go
fi
if ! command -v xdg-open >/dev/null; then sudo apt install -y xdg-utils; fi
go version
go test ./...
if command -v node >/dev/null && node -e 'process.exit(+process.versions.node.split(".")[0]>=20?0:1)'; then
    node --test tests/engine.test.js tests/ui-smoke.test.js
fi
mkdir -p bin
go build -trimpath -o bin/ot-cutover-guard .
if (( launch )); then exec ./bin/ot-cutover-guard; fi
echo "Installed. Run ./run.sh or ./bin/ot-cutover-guard"
