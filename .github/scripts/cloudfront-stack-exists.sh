#!/usr/bin/env bash
# Tells the deploy-cloudfront job whether stack cadendengel-cloudfront exists, so the job only ever
# updates it and never creates a second distribution.
# Writes exists=true or exists=false to $GITHUB_OUTPUT. A missing stack (the import in
# infrastructure/cloudfront/README.md has not been run) is a warning and exits 0; any other
# describe-stacks error (for example AccessDenied) is shown and exits non-zero.
set -euo pipefail

STACK_NAME='cadendengel-cloudfront'
REGION='us-east-2'

: "${GITHUB_OUTPUT:?GITHUB_OUTPUT must be set (run this from a GitHub Actions step)}"

errfile="$(mktemp)"
trap 'rm -f "$errfile"' EXIT

rc=0
aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$REGION" \
  >/dev/null 2>"$errfile" || rc=$?

if [ "$rc" -eq 0 ]; then
  echo "exists=true" >> "$GITHUB_OUTPUT"
  echo "Stack $STACK_NAME exists in $REGION: the CloudFront template will be deployed."
  exit 0
fi

if grep -qF 'does not exist' "$errfile"; then
  echo "::warning title=CloudFront stack not imported::Stack $STACK_NAME does not exist in $REGION: the import in infrastructure/cloudfront/README.md has not been run, so the CloudFront template was not deployed."
  echo "exists=false" >> "$GITHUB_OUTPUT"
  exit 0
fi

cat "$errfile" >&2
echo "::error::describe-stacks for $STACK_NAME failed (exit $rc)"
exit "$rc"
