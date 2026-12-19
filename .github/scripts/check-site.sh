#!/usr/bin/env bash
# Checks one URL: the final answer must be 200 and the body must pass the named check:
#   title   (default) the body holds the site's title tag
#   counter the body is exactly the JSON object {"value":N} with N an unquoted non-negative integer
# Usage: check-site.sh <url> [title|counter]   (RETRY_DELAY=<seconds> overrides the 60 s retry wait, for local testing)
set -euo pipefail

# Must match the title tag in client/index.html (raw HTML, entity encoded).
EXPECTED_TITLE='<title>Caden Dengel - Software Engineer &amp; QA</title>'

usage() {
  echo "Usage: $0 <url> [title|counter]" >&2
  exit 2
}
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  usage
fi
url="$1"
check="${2:-title}"
case "$check" in
  title|counter) ;;
  *) usage ;;
esac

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

if [ "$check" = "counter" ]; then
  # Plain bash only, so it also runs in Git Bash. The counter proxy answers exactly {"value":N}, so
  # the whole body must be that one object (whitespace allowed): extra or duplicate keys fail.
  # Bash drops NUL bytes when it reads a file into a variable, so a body holding any NUL fails first.
  if [ "$(tr -d '\000' < "$tmpfile" | wc -c)" -ne "$(wc -c < "$tmpfile")" ]; then
    echo "FAIL $url answered 200 but the body holds NUL bytes, so it is not JSON" >&2
    exit 1
  fi
  body="$(cat "$tmpfile")"
  # JSON allows only space, tab, LF and CR between tokens ([[:space:]] would also let \f and \v through).
  ws=$'[ \t\r\n]*'
  value_re="^$ws\{$ws\"value\"$ws:$ws(0|[1-9][0-9]*)$ws\}$ws\$"
  if ! [[ "$body" =~ $value_re ]]; then
    echo "FAIL $url answered 200 but the body is not JSON with a numeric value: ${body:0:200}" >&2
    exit 1
  fi
  echo "OK $url 200 value=${BASH_REMATCH[1]}"
  exit 0
fi

if ! grep -qF "$EXPECTED_TITLE" "$tmpfile"; then
  echo "FAIL $url answered 200 but the expected title was not found: $EXPECTED_TITLE" >&2
  exit 1
fi

echo "OK $url 200"
