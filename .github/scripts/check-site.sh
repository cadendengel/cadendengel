#!/usr/bin/env bash
# Checks one URL: the final answer must be 200, then the body is checked by mode.
#   title (default): the body must hold the site's title tag.
#   counter: the body must be a JSON object whose "value" is a non-negative integer (the read-only visit counter).
# Usage: check-site.sh <url> [title|counter]   (RETRY_DELAY=<seconds> overrides the 60 s retry wait, for local testing)
set -euo pipefail

# Must match the title tag in client/index.html (raw HTML, entity encoded).
EXPECTED_TITLE='<title>Caden Dengel - Software Engineer &amp; QA</title>'

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "Usage: $0 <url> [title|counter]" >&2
  exit 2
fi
url="$1"
mode="${2:-title}"
if [ "$mode" != "title" ] && [ "$mode" != "counter" ]; then
  echo "Usage: $0 <url> [title|counter]" >&2
  exit 2
fi

tmpfile="$(mktemp)"
trap 'rm -f "$tmpfile"' EXIT

# --fail makes curl treat a 4xx/5xx answer as an error, so --retry-all-errors retries it too
# (without it curl retries only 408, 429, 500, 502, 503, 504, 522 and 524).
# On the final failure curl exits non-zero but still prints the last status code.
rc=0
status="$(curl --silent --show-error --fail --location --max-time 20 --retry 2 \
  --retry-delay "${RETRY_DELAY:-60}" --retry-all-errors \
  --output "$tmpfile" --write-out '%{http_code}' "$url")" || rc=$?

if [ -z "$status" ] || [ "$status" = "000" ]; then
  echo "FAIL $url gave no HTTP answer (curl exit $rc), expected 200" >&2
  exit 1
fi
if [ "$status" != "200" ]; then
  echo "FAIL $url answered $status, expected 200" >&2
  exit 1
fi

if [ "$mode" = "counter" ]; then
  # A flat JSON object (string, number or literal members) with an unquoted non-negative integer "value".
  # Plain bash only, so this also runs in Git Bash. Newlines are dropped so a pretty-printed body still matches.
  body="$(tr -d '\r\n' < "$tmpfile")"
  ws='[[:space:]]*'
  str='"([^"\\]|\\.)*"'
  member="$str$ws:$ws($str|-?[0-9][-+.eE0-9]*|null|true|false)$ws,$ws"
  pattern="^$ws\\{$ws($member)*\"value\"$ws:$ws(0|[1-9][0-9]*)$ws[,}]"
  if [[ ! "$body" =~ $pattern ]]; then
    echo "FAIL $url answered 200 but the body is not a JSON object with a numeric value: ${body:0:100}" >&2
    exit 1
  fi
  # The match ends in the number plus the , or } after it: drop that and everything up to the last colon.
  value="${BASH_REMATCH[0]%?}"
  value="${value##*:}"
  value="${value//[[:space:]]/}"
  echo "OK $url 200 value=$value"
  exit 0
fi

if ! grep -qF "$EXPECTED_TITLE" "$tmpfile"; then
  echo "FAIL $url answered 200 but the expected title was not found: $EXPECTED_TITLE" >&2
  exit 1
fi

echo "OK $url 200"
