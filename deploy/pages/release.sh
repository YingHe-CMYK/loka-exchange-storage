#!/bin/sh
# Only the existing exchange Pages package is published. Abort before upload on any failed check.
set -eu
cd "$(dirname "$0")"
./build.sh
# Wrangler walks up to unrelated apps' .wrangler/deploy/config.json.
# Only copy the verified assets and the explicit service bindings.
stage=$(mktemp -d "${TMPDIR:-/tmp}/loka-exchange-pages.XXXXXXXX")
trap 'node -e "require(\"node:fs\").rmSync(process.argv[1],{recursive:true,force:true})" "$stage"' EXIT
cp -R public wrangler.jsonc "$stage/"
node --input-type=module -e 'import {verifyBundle} from "./release-check.mjs"; if(verifyBundle(process.argv[1])!==verifyBundle())throw Error("Staging mismatch")' "$stage/public"
(cd "$stage" && "${WRANGLER_BIN:-wrangler}" pages deploy public --project-name loka-round-exchange --branch main --commit-dirty=true)
for wait_seconds in 2 5 10 15 25; do
  sleep "$wait_seconds"
  if node release-check.mjs live; then exit 0; fi
done
echo "Live verification failed. Inspect the deployment before promoting any further changes." >&2
exit 1
