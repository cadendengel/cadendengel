#!/usr/bin/env bash
# Puts a new resume PDF on the live site when its content changed. The deploy-resume job in deploy.yml
# runs it from the repo root, with AWS credentials, after the site is up.
# The live PDF carries the key of the page it was printed from (resume/build.mjs --key) in its metadata:
#   same key          nothing is printed or uploaded, exit 0
#   another or none   the PDF is printed, uploaded with its key and invalidated, exit 0
#   no new PDF made   the live PDF stays; only when none is live the repo's PDF goes up, without a key,
#                     so that the next release prints again; exit 1
# Any other error exits 1 and never uploads the repo's PDF. Every exit 1 comes with one ::error:: line.
# Nothing here prints text of the resume.
set -euo pipefail

BUCKET='cadendengel'
OBJECT='img/Caden_Dengel_Resume.pdf'
DISTRIBUTION='EEFOQLPBESWP'
STATS='client/public/stats.json'
FALLBACK="client/public/$OBJECT"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fail() {
  echo "::error::$1"
  exit 1
}

# upload FILE [more options of aws s3 cp]
upload() {
  aws s3 cp "$1" "s3://$BUCKET/$OBJECT" "${@:2}" \
    --content-type application/pdf --cache-control "public,max-age=3600"
}

invalidate() {
  aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths "/$OBJECT"
}

# not_refreshed CAUSE: no new PDF could be made.
not_refreshed() {
  if [ "$live" = yes ]; then
    fail "The resume was not refreshed: $1. The PDF that was live stays up."
  fi
  upload "$FALLBACK" \
    || fail "The resume was not refreshed: $1. No PDF is up: none was live, and uploading the repo's PDF failed."
  invalidate \
    || fail "The resume was not refreshed: $1. The repo's PDF is up, because none was live, but the CloudFront invalidation failed."
  fail "The resume was not refreshed: $1. The repo's PDF is up, because none was live."
}

live=yes
if ! live_key="$(aws s3api head-object --bucket "$BUCKET" --key "$OBJECT" \
  --query 'Metadata."resume-key"' --output text 2>"$tmp/head-error")"; then
  if ! grep -qF '(404)' "$tmp/head-error"; then
    cat "$tmp/head-error" >&2
    fail "The resume was not refreshed: the live PDF could not be looked up. Nothing was uploaded, so what was live stays up."
  fi
  live=no
  live_key=''
fi

(cd resume && npm ci) || not_refreshed "npm ci failed in resume/"

key="$(node resume/build.mjs --stats "$STATS" --key)" || not_refreshed "its key could not be made"
[[ "$key" =~ ^[0-9a-f]{64}$ ]] || not_refreshed "its key is not a SHA-256"

if [ "$key" = "$live_key" ]; then
  echo "The resume is unchanged: the live PDF has the same key. Nothing was printed or uploaded."
  exit 0
fi

node resume/build.mjs --stats "$STATS" --out "$tmp/resume.pdf" >/dev/null || not_refreshed "printing the PDF failed"

upload "$tmp/resume.pdf" --metadata "resume-key=$key" \
  || fail "The resume was not refreshed: uploading the new PDF failed. What was live before stays up."
invalidate \
  || fail "The new resume PDF is uploaded, but the CloudFront invalidation failed: visitors can get the old one for up to an hour."
echo "A new resume PDF is up."
