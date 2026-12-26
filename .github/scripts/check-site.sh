#!/usr/bin/env bash
# Checks one URL: the final answer must be 200 and the body must pass the named check:
#   title   (default) the body holds the site's title tag
#   page    title, and the page's own stylesheet (the one under /assets/) answers 200 as text/css
#   counter the body is exactly the JSON object {"value":N} with N an unquoted non-negative integer
# Usage: check-site.sh <url> [title|page|counter]   (RETRY_DELAY=<seconds> overrides the 60 s retry wait, for local testing)
set -euo pipefail

# Must match the title tag in client/index.html (raw HTML, entity encoded).
EXPECTED_TITLE='<title>Caden Dengel - Software Engineer &amp; QA</title>'

usage() {
  echo "Usage: $0 <url> [title|page|counter]" >&2
  exit 2
}
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  usage
fi
url="$1"
check="${2:-title}"
case "$check" in
  title|page|counter) ;;
  *) usage ;;
esac

tmpfile="$(mktemp)"
trap 'rm -f "$tmpfile"' EXIT

# Requests $1 into tmpfile and exits with a FAIL line unless the final answer is 200. Sets final_url
# (the address after redirects) and content_type.
fetch() {
  local out status rc=0
  # --fail makes curl treat a 4xx/5xx answer as an error, so --retry-all-errors retries it too
  # (without it curl retries only 408, 429, 500, 502, 503, 504, 522 and 524).
  # On the final failure curl exits non-zero but still prints the last status code.
  out="$(curl --silent --show-error --fail --location --max-time 20 --retry 2 \
    --retry-delay "${RETRY_DELAY:-60}" --retry-all-errors \
    --output "$tmpfile" --write-out '%{http_code} %{url_effective} %{content_type}' "$1")" || rc=$?
  # content_type can hold spaces, so it is written and read last.
  read -r status final_url content_type <<<"$out"

  if [ -z "$status" ] || [ "$status" = "000" ]; then
    echo "FAIL $1 gave no HTTP answer (curl exit $rc), expected 200" >&2
    exit 1
  fi
  if [ "$status" != "200" ]; then
    echo "FAIL $1 answered $status, expected 200" >&2
    exit 1
  fi
}

fetch "$url"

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

# grep exits 1 when it finds nothing and higher when it could not search at all.
grep_rc=0
grep -qF "$EXPECTED_TITLE" "$tmpfile" || grep_rc=$?
if [ "$grep_rc" -gt 1 ]; then
  echo "FAIL $url answered 200 but the page could not be read (grep exit $grep_rc)" >&2
  exit 1
fi
if [ "$grep_rc" -ne 0 ]; then
  echo "FAIL $url answered 200 but the expected title was not found: $EXPECTED_TITLE" >&2
  exit 1
fi

if [ "$check" = "page" ]; then
  # The page's own stylesheet is the one the build links under /assets/, so the Google Fonts link in
  # the noscript tag does not count. Attributes may come in any order and a tag may span lines.
  # A link inside a comment, a script or a noscript does not count either; other odd places are not
  # looked for. Plain bash only, so no tool can fail here: the page is read in pieces that each start
  # right after a "<", and "inside" names what the piece stands in, until its end comes.
  rel_re="[[:space:]]rel[[:space:]]*=[[:space:]]*[\"']?stylesheet([\"'[:space:]/]|\$)"
  href_re="[[:space:]][Hh][Rr][Ee][Ff][[:space:]]*=[[:space:]]*[\"']?(/assets/[^\"'[:space:]]*)"
  path=""
  inside=""
  while IFS= read -r -d '<' piece || [ -n "$piece" ]; do
    lower="${piece,,}"
    case "$inside" in
      comment)
        [[ "$piece" != *'-->'* && "$piece" != *'--!>'* ]] || inside=""
        continue
        ;;
      script|noscript)
        [[ "$lower" != "/$inside"[[:space:]/\>]* ]] || inside=""
        continue
        ;;
    esac
    case "$lower" in
      '!--'*)
        # <!--> and <!---> are whole comments.
        case "${piece#!--}" in
          '>'*|'->'*|*'-->'*|*'--!>'*) ;;
          *) inside=comment ;;
        esac
        ;;
      script[[:space:]/\>]*) inside=script ;;
      noscript[[:space:]/\>]*) inside=noscript ;;
      link[[:space:]/]*'>'*)
        if [[ "${lower%%>*}" =~ $rel_re ]] && [[ "${piece%%>*}" =~ $href_re ]]; then
          path="${BASH_REMATCH[1]}"
          break
        fi
        ;;
    esac
  done < "$tmpfile"
  if [ -z "$path" ]; then
    echo "FAIL $url answered 200 but the page names no stylesheet under /assets/" >&2
    exit 1
  fi
  # The path starts at the root, so only the scheme and host of the page's final address are kept.
  [[ "$final_url" =~ ^[^:]+://[^/?#]+ ]]
  css_url="${BASH_REMATCH[0]}$path"
  fetch "$css_url"
  type_re='^text/css[[:space:]]*(;.*)?$'
  if ! [[ "${content_type,,}" =~ $type_re ]]; then
    echo "FAIL $css_url answered 200 as '$content_type', expected text/css" >&2
    exit 1
  fi
  echo "OK $url 200 stylesheet=$css_url"
  exit 0
fi

echo "OK $url 200"
