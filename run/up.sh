#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/compose.sh"

running=0
check_mode
if [[ $running == 1 && ${FORCE:-0} != 1 ]]; then
  fail "$mode already active. To rebuild: FORCE=1 bash run/up.sh $mode"
fi

args=(up --detach --wait --wait-timeout 120)
case "${BUILD:-1}" in
  1) args+=(--build) ;;
  0) args+=(--no-build) ;;
  *) fail "BUILD must be 0 or 1." ;;
esac

case "${NET_TUNE:-0}" in
  0) ;;
  1)
    [[ $(uname -s) == Linux ]] || fail "NET_TUNE=1 requires a Linux host."
    if [[ $EUID == 0 ]]; then
      bash run/sysctl-net.sh
    else
      sudo bash run/sysctl-net.sh
    fi ;;
  *) fail "NET_TUNE must be 0 or 1." ;;
esac

if ! compose "${args[@]}"; then
  compose ps --all >&2 || true
  fail "Startup failed. Check docker compose -f docker-compose.yml -f docker-compose.$mode.yml logs --tail 80"
fi
if [[ $mode == dev ]]; then
  echo 'Dev ready at http://localhost:3000'
else
  echo 'Production containers ready. Site: https://calc.rlawjddn00.online'
fi
