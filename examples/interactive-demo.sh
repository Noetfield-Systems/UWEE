#!/bin/sh
set -eu
session=demo-$$
trap 'node bin/uwee.mjs browser close --session "$session" >/dev/null 2>&1 || true' EXIT
node bin/uwee.mjs browser open https://example.com --session "$session"
node bin/uwee.mjs browser snapshot --session "$session"
node bin/uwee.mjs browser verify 'Example Domain' --session "$session"
node bin/uwee.mjs browser screenshot example.png --session "$session"
