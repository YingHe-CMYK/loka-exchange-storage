#!/bin/sh
set -eu
cd "$(dirname "$0")"
node build-valuation.mjs
node check-geo.mjs
node --test release-check.test.mjs
node release-check.mjs preflight
