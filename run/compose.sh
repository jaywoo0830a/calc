# Shared by up.sh and down.sh. Keep the same Compose project and named volumes.
cd "$(dirname "${BASH_SOURCE[0]}")/.."

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 1 && ( $1 == dev || $1 == prod ) ]] || fail "Usage: $0 <dev|prod>"
mode=$1
compose() {
  docker compose -f docker-compose.yml -f "docker-compose.$mode.yml" "$@"
}

# The API can be the only remaining container after a partial startup.
# Check its mode as well, including containers created before the mode label.
check_mode() {
  local ids records name state label files active
  compose config --quiet
  ids=$(compose ps --all --quiet)
  [[ -n $ids ]] || return 0
  # Docker returns one hex container ID per line.
  # shellcheck disable=SC2086
  records=$(docker inspect --format '{{.Name}}|{{.State.Status}}|{{index .Config.Labels "calc.mode"}}|{{index .Config.Labels "com.docker.compose.project.config_files"}}' $ids)
  while IFS='|' read -r name state label files; do
    case "$name" in
      /calc-dev|/calc|/calc-api|/calc-caddy) ;;
      *) continue ;;
    esac
    case "$label" in
      dev|prod) active=$label ;;
      *)
        case "$files" in
          *docker-compose.dev.yml*) active=dev ;;
          *docker-compose.prod.yml*) active=prod ;;
          *) fail "Cannot determine mode of $name. Check docker compose ps -a." ;;
        esac ;;
    esac
    [[ $active == "$mode" ]] || fail "$name belongs to $active. Stop it with bash run/down.sh $active before switching."
    case "$state" in
      running|restarting|paused) running=1 ;;
    esac
  done <<< "$records"
}
