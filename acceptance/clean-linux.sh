#!/bin/bash
set -euo pipefail
# Run inside a disposable node:22-bookworm-slim container, not on an existing host.
out="$PWD/receipts"
mkdir -p "$out"
exec > >(tee "$out/linux-clean-install.log") 2>&1
tmp=$(mktemp -d)
export HOME="$tmp/home"
mkdir -p "$HOME"
session="uwee-clean-$$"
trap 'uwee native --session "$session" close >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
npm pack --pack-destination "$tmp"
npm install -g --include=optional "$tmp"/*.tgz
uwee native --version
# Deliberately reproduce the old behavior: download only, no system libraries.
uwee native install
chrome=$(find "$HOME/.agent-browser/browsers" -type f -name chrome -print -quit)
test -n "$chrome"
set +e
"$chrome" --version > "$tmp/before.txt" 2>&1
before=$?
set -e
cat "$tmp/before.txt"
test "$before" -ne 0
grep -F 'libglib-2.0.so.0' "$tmp/before.txt"
# The fixed default delegates to upstream install --with-deps.
uwee setup
"$chrome" --version
ldd "$chrome" | tee "$tmp/ldd.txt"
! grep -F 'not found' "$tmp/ldd.txt"
uwee doctor | tee "$tmp/doctor.txt"
grep -E '0 fail' "$tmp/doctor.txt"
uwee native --session "$session" open about:blank
test "$(uwee native --session "$session" get url)" = about:blank
uwee native --session "$session" close
node --input-type=module -e 'import fs from "node:fs";const [before,doctor,ldd]=process.argv.slice(1);fs.writeFileSync("receipts/linux-clean-install.json",JSON.stringify({verified:true,commit:process.env.GITHUB_SHA??null,platform:process.platform,arch:process.arch,baseline:"node:22-bookworm-slim",missingLibrary:"libglib-2.0.so.0",before:fs.readFileSync(before,"utf8"),doctor:fs.readFileSync(doctor,"utf8"),dependencyReadback:fs.readFileSync(ldd,"utf8"),nativeLaunch:true},null,2)+"\n")' "$tmp/before.txt" "$tmp/doctor.txt" "$tmp/ldd.txt"
