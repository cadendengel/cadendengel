#!/usr/bin/env bash
# Runs check-site.sh (the title check) on each URL and tries again when it fails, for use right after
# a deploy. check-site.sh itself does not retry a 200 with the wrong title, which is what a cached
# old page looks like, so the whole check is repeated here.
# Every URL is checked even when an earlier one failed.
# Usage: check-live.sh <url> [<url>...]
#   ATTEMPTS=<n>          tries per URL (default 5)
#   WAIT=<seconds>        wait between tries (default 20)
#   RETRY_DELAY=<seconds> curl's own retry wait inside check-site.sh (default 5 here)
# Exit code: 0 every URL passed, 1 a URL never passed, 2 no URL given.
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <url> [<url>...]" >&2
  exit 2
fi

attempts="${ATTEMPTS:-5}"
wait_seconds="${WAIT:-20}"
export RETRY_DELAY="${RETRY_DELAY:-5}"
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

check_with_retries() {
  local url="$1" try
  for ((try = 1; try <= attempts; try++)); do
    if bash "$dir/check-site.sh" "$url"; then
      return 0
    fi
    echo "Try $try of $attempts failed for $url" >&2
    if [ "$try" -lt "$attempts" ]; then
      sleep "$wait_seconds"
    fi
  done
  return 1
}

failed=0
for url in "$@"; do
  check_with_retries "$url" || failed=1
done
exit "$failed"
