#!/usr/bin/env bash
# Checks one URL: the final answer must be 200 and the body must hold the site's title tag.
# Usage: check-site.sh <url>   (RETRY_DELAY=<seconds> overrides the 60 s retry wait, for local testing)
set -euo pipefail

# Must match the title tag in client/index.html (raw HTML, entity encoded).
EXPECTED_TITLE='<title>Caden Dengel - Software Engineer &amp; QA</title>'

if [ "$#" -ne 1 ]; then
  echo "Usage: $0 <url>" >&2
  exit 2
fi
url="$1"

tmpfile="$(mktemp)"
trap 'rm -f "$tmpfile"' EXIT

status="$(curl --silent --show-error --location --max-time 20 --retry 2 \
  --retry-delay "${RETRY_DELAY:-60}" --retry-all-errors \
  --output "$tmpfile" --write-out '%{http_code}' "$url")" || status="curl-failed"

if [ "$status" != "200" ]; then
  echo "FAIL $url answered $status, expected 200" >&2
  exit 1
fi

if ! grep -qF "$EXPECTED_TITLE" "$tmpfile"; then
  echo "FAIL $url answered 200 but the expected title was not found: $EXPECTED_TITLE" >&2
  exit 1
fi

echo "OK $url 200"
