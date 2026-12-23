#!/usr/bin/env bash
# Optional Linux host tuning. Never lower limits or change TCP defaults.
set -euo pipefail

case "${1:-}" in
  --dry-run|--persist|'') action=${1:-apply} ;;
  *) echo "Usage: bash $0 [--dry-run|--persist]" >&2; exit 2 ;;
esac
[[ $# -le 1 ]] || { echo "Only one option is allowed." >&2; exit 2; }
[[ $(uname -s) == Linux ]] || { echo "Linux hosts only. No changes made." >&2; exit 1; }
command -v sysctl >/dev/null || { echo "Install sysctl (procps) first." >&2; exit 1; }
if [[ $action != --dry-run && $EUID != 0 ]]; then
  echo "Use sudo for writes or --dry-run to preview." >&2
  exit 1
fi

conf=/etc/sysctl.d/99-calc-network.conf
header='# Managed by calc/run/sysctl-net.sh'
if [[ -e /etc/sysctl.d/99-net-tuning.conf ]]; then
  echo "Review existing /etc/sysctl.d/99-net-tuning.conf for conflicting values." >&2
fi
if [[ $action == --persist ]]; then
  if [[ -L $conf || ( -e $conf && $(head -n 1 "$conf") != "$header" ) ]]; then
    echo "Refusing to overwrite unmanaged $conf" >&2
    exit 1
  fi
  tmp=$(mktemp "$conf.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  echo "$header" > "$tmp"
fi

limit=33554432
supported=0
for key in net.core.rmem_max net.core.wmem_max net.ipv4.tcp_rmem net.ipv4.tcp_wmem; do
  if ! current=$(sysctl -n "$key"); then
    echo "Skipping unavailable $key" >&2
    continue
  fi
  read -r minimum default maximum extra <<< "$current"
  case "$key" in
    net.core.*) maximum=$minimum; prefix='' ;;
    net.ipv4.*) prefix="$minimum $default " ;;
  esac
  [[ $maximum =~ ^[0-9]+$ && -z $extra ]] || { echo "Unexpected $key: $current" >&2; exit 1; }
  supported=$((supported + 1))
  if (( maximum > limit )); then
    echo "$key: keeping higher maximum $maximum"
    continue
  fi
  entry="$key=$prefix$limit"
  if (( maximum == limit )); then
    echo "$key: unchanged"
  elif [[ $action == --dry-run ]]; then
    echo "$key: $current -> $prefix$limit"
  else
    sysctl -w "$entry"
  fi
  if [[ $action == --persist ]]; then
    echo "$entry" >> "$tmp"
  fi
done

(( supported > 0 )) || { echo "No supported keys found." >&2; exit 1; }
if [[ $action == --persist ]]; then
  chmod 644 "$tmp"
  mv -f "$tmp" "$conf"
  trap - EXIT
  echo "Saved to $conf"
fi
