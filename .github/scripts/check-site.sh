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

if ! grep -qF "$EXPECTED_TITLE" "$tmpfile"; then
  echo "FAIL $url answered 200 but the expected title was not found: $EXPECTED_TITLE" >&2
  exit 1
fi

if [ "$check" = "page" ]; then
  # The page's own stylesheet is the one the build links under /assets/, so the Google Fonts link in
  # the noscript tag does not count. Attributes may come in any order and a tag may span lines.
  # A browser loads no link that is only text (in a comment, a script, a style, a noscript, another tag's
  # attribute), so grep splits the page from left to right the way a browser does, one piece a line:
  # a comment, an element that holds only text (without its end tag), or a single tag. Whatever is
  # never closed runs to the end of the page. In the patterns \x27 is a single quote.
  attributes='(?:=\s*(?:"[^"]*(?:"|$)|\x27[^\x27]*(?:\x27|$))|[^>])*+'
  comment='<!--(?:-?>|.*?(?:--!?>|$))|<(?:[!?]|/[^a-z>])[^>]*'
  text_only="<(script|style|textarea|title|iframe|noembed|noframes|noscript|xmp)(?=[\s/>])$attributes>.*?(?=</\1[\s/>]|\$)"
  any_tag="</?[a-z]$attributes(?:>|\$)"
  pieces="$(tr '\r\n\000' '   ' < "$tmpfile" | LC_ALL=C grep -aoiP "$comment|$text_only|$any_tag")" || true
  attribute_re="^[[:space:]/]*([^[:space:]/>=]+)([[:space:]]*=[[:space:]]*(\"([^\"]*)\"|'([^']*)'|([^[:space:]\"'>][^[:space:]>]*)))?"
  path=""
  templates=0
  while IFS= read -r piece; do
    # A template's content is not part of the page, and templates can be nested.
    case "${piece,,}" in
      '<template'[[:space:]/\>]*) templates=$((templates + 1)) ;;
      '</template'[[:space:]/\>]*) [ "$templates" -eq 0 ] || templates=$((templates - 1)) ;;
      '<link'[[:space:]/]*'>')
        [ "$templates" -eq 0 ] || continue
        rel=""
        href=""
        rest="${piece:5}"
        while [[ "$rest" =~ $attribute_re ]]; do
          rest="${rest:${#BASH_REMATCH[0]}}"
          value="${BASH_REMATCH[4]}${BASH_REMATCH[5]}${BASH_REMATCH[6]}"
          # When an attribute is repeated, the first one counts.
          case "${BASH_REMATCH[1],,}" in
            rel) rel="${rel:-${value,,}}" ;;
            href) href="${href:-$value}" ;;
          esac
        done
        if [ "$rel" = "stylesheet" ] && [[ "$href" == /assets/* ]]; then
          path="$href"
          break
        fi
        ;;
    esac
  done <<<"$pieces"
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
