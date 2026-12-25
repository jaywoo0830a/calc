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
  *" config") printf 'name: example\nvolumes:\n  api_data:\n    name: example_api_data\n  api_models:\n    name: example_api_models\n' ;;
  "context show") echo test ;;
  "volume ls "*) printf '%s\n' "${VOLUMES-example_api_data
example_api_models
example_caddy_data
other_api_data}" ;;
  "volume inspect "*) volume=${!#}; echo "${OWNER:-example}|${volume#example_}" ;;
  "volume rm example_api_data"|"volume rm example_api_models"|*" rm --stop --force calc api") ;;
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
  if bash "$@" >/dev/null 2>&1 || grep -Eq ' (up |down$|rm )' "$CALLS"; then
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
# Every destructive Docker operation is intercepted by the stub above.
reject run/factory-reset.sh prod --force
reject run/factory-reset.sh prod --apply extra
reject run/factory-reset.sh dev --apply <<< 'RESET example dev'
reject run/factory-reset.sh prod --apply <<< 'RESET example dev'
OWNER=other reject run/factory-reset.sh prod --apply <<< 'RESET example prod'
: > "$CALLS"
bash run/factory-reset.sh prod >/dev/null
VOLUMES='' bash run/factory-reset.sh prod --apply >/dev/null
if grep -q ' rm ' "$CALLS"; then exit 1; fi
bash run/factory-reset.sh prod --apply <<< 'RESET example prod' >/dev/null
[[ $(grep ' rm ' "$CALLS") == 'compose -f docker-compose.yml -f docker-compose.prod.yml rm --stop --force calc api
volume rm example_api_data
volume rm example_api_models' ]]
# Exercise the standalone reset in a disposable copy. Never pass the repository path.
mkdir -p "$tmp/run" "$tmp/server/data/archives"
cp run/factory-reset.sh "$tmp/run/"
touch "$tmp/server/db.js" "$tmp/server/data/archives/test.zip" "$tmp/server/data/.hidden"
ln -s "$tmp/server/db.js" "$tmp/server/data/link"
root=$(cd -P "$tmp" && pwd -P)
bash "$tmp/run/factory-reset.sh" local >/dev/null
reject "$tmp/run/factory-reset.sh" local --apply <<< 'no'
[[ -f $tmp/server/data/archives/test.zip ]]
bash "$tmp/run/factory-reset.sh" local --apply <<< "RESET $root/server/data" >/dev/null
[[ -f $tmp/server/db.js ]]
rmdir "$tmp/server/data"
rm "$tmp/server/db.js" "$tmp/run/factory-reset.sh"
rmdir "$tmp/server" "$tmp/run"
echo 'Compose config, lifecycle and factory reset checks passed.'
