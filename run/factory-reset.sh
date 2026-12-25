#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: bash run/factory-reset.sh <dev|prod|local> [--dry-run|--apply]"
  echo 'Default: preview only. --apply requires typing the displayed confirmation.'
  echo 'dev and prod share Compose data. local targets only this checkout’s server/data.'
}
case ${1:-} in
  -h|--help) usage; exit ;;
  dev|prod|local) ;;
  *) usage >&2; exit 2 ;;
esac
action=--dry-run
if (( $# >= 2 )); then action=$2; fi
if (( $# > 2 )) || [[ $action != --dry-run && $action != --apply ]]; then
  usage >&2
  exit 2
fi
set -- "$1"

confirm_reset() {
  local answer
  if [[ $action == --dry-run ]]; then
    echo 'Preview only. Run again with --apply to request deletion.'
    exit 0
  fi
  echo 'Permanent deletion. No backup will be made.'
  printf 'Type exactly "%s" to continue: ' "$1"
  if ! IFS= read -r answer || [[ $answer != "$1" ]]; then
    echo 'Cancelled.' >&2
    exit 1
  fi
}

echo 'Browser storage is separate. Close other Calc tabs and open /factory-reset.html on each device.'
if [[ $1 == local ]]; then
  cd "$(dirname "$0")/.."
  [[ -f server/db.js && ! -L server && ! -L server/data ]] || {
    echo 'Expected a local Calc server directory without symlinks.' >&2
    exit 1
  }
  target="$(pwd -P)/server/data"
  echo "Standalone API only. Stop the local API first. Target: $target"
  [[ -d server/data ]] || { echo 'No local data directory.'; exit 0; }
  confirm_reset "RESET $target"
  # Stay inside the original directory even if its parent is renamed.
  cd -P server/data
  [[ $PWD == "$target" ]] || exit 1
  find . -xdev -depth -mindepth 1 -delete
  echo 'Local API data cleared.'
  exit 0
fi

source "$(dirname "$0")/compose.sh"
config=$(compose config)
project=$(awk '$1 == "name:" && /^name:/ {print $2}' <<< "$config")
[[ $project =~ ^[a-z0-9][a-z0-9_-]*$ ]] || fail 'Cannot identify Compose project.'
context=$(docker context show)
echo "Docker context: $context   Host override: ${DOCKER_HOST:-none}"
echo "Project: $project   Mode: $mode"
echo "Stop and remove only calc and api. Keep shared Caddy, TLS certificates and images."
echo "Delete shared dev/prod volumes: ${project}_api_data and ${project}_api_models"
echo 'This includes the database, ZIP archives, learning history and downloaded models.'
for key in api_data api_models; do
  grep -Fxq "    name: ${project}_$key" <<< "$config" || fail "Unexpected Compose volume for $key."
done

# Validate both targets before interrupting either service. Never use down -v or prune.
inspect_targets() {
  local names key volume owner
  names=$(docker volume ls --format '{{.Name}}')
  targets=()
  for key in api_data api_models; do
    volume=${project}_$key
    if grep -Fxq "$volume" <<< "$names"; then
      owner=$(docker volume inspect --format '{{index .Labels "com.docker.compose.project"}}|{{index .Labels "com.docker.compose.volume"}}' "$volume")
      [[ $owner == "$project|$key" ]] || fail "Unexpected owner of $volume. Aborting."
      targets+=("$volume")
    fi
  done
}
running=0
check_mode
inspect_targets
if (( ${#targets[@]} == 0 )); then
  echo 'No matching volumes.'
  exit 0
fi
printf 'Found %s\n' "${targets[@]}"
planned="${targets[*]}"
confirm_reset "RESET $project $mode"
[[ $(docker context show) == "$context" ]] || fail 'Docker context changed.'
check_mode
inspect_targets
[[ ${targets[*]-} == "$planned" ]] || fail 'Volume list changed. Run the preview again.'
compose rm --stop --force calc api
for volume in "${targets[@]}"; do
  docker volume rm "$volume" || fail "Could not remove $volume. Reset may be incomplete. Check attached containers."
done
echo "Calc data cleared. Restart with FORCE=1 bash run/up.sh $mode"
