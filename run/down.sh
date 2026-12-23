#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/compose.sh"

check_mode
compose down
echo "Stopped $mode. Named volumes retained."
