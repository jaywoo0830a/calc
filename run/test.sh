#!/usr/bin/env bash
# Validate real Compose merges, then simulate lifecycle commands without a daemon.
set -euo pipefail
cd "$(dirname "$0")/.."
for file in run/*.sh; do bash -n "$file"; done
for mode in dev prod; do
  docker compose -f docker-compose.yml -f "docker-compose.$mode.yml" config --quiet
done

tmp=$(mktemp -d)
trap 'rm -f "$tmp/docker" "$tmp/calls"; rmdir "$tmp"' EXIT
export PATH="$tmp:$PATH" CALLS="$tmp/calls"
export BUILD=1 FORCE=0 NET_TUNE=0 RECORD=''
cat > "$tmp/docker" <<'MOCK'
#!/usr/bin/env bash
echo "$*" >> "$CALLS"
case "$*" in
  *" config --quiet") ;;
  *" ps --all --quiet") if [[ -n $RECORD ]]; then echo abcd; fi ;;
  "inspect "*) echo "$RECORD" ;;
  *" up "*|*" down") ;;
  *) exit 2 ;;
esac
MOCK
chmod +x "$tmp/docker"
[[ $(command -v docker) == "$tmp/docker" ]] || exit 1

reject() {
  : > "$CALLS"
  if bash "$@" >/dev/null 2>&1 || grep -Eq ' (up |down$)' "$CALLS"; then
    echo "Unexpected command: $*" >&2
    exit 1
  fi
}
reject run/up.sh
reject run/down.sh staging
reject run/up.sh dev extra
RECORD='/calc-api|running||/app/docker-compose.yml,/app/docker-compose.dev.yml'
reject run/up.sh dev
reject run/down.sh prod
FORCE=1 reject run/up.sh prod
FORCE=1 bash run/up.sh dev >/dev/null
grep -q ' up .*--wait .*--build$' "$CALLS"
RECORD='/calc-api|exited|prod|'
reject run/up.sh dev
BUILD=0 bash run/up.sh prod >/dev/null
grep -q ' up .*--no-build$' "$CALLS"
bash run/down.sh prod >/dev/null
grep -q 'prod.yml down$' "$CALLS"
echo 'Compose config and lifecycle checks passed.'
