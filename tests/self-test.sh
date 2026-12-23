#!/usr/bin/env bash
# Installs the pipeline into a throwaway empty project and checks the result.
# Usage: bash tests/self-test.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
T="$(mktemp -d)"; LOG="$(mktemp)"; trap 'rm -rf "$T" "$LOG"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "ok   $*"; }

for f in "$HERE"/pipeline/tools/*/*.mjs "$HERE"/pipeline/tools/pipeline/viewer/*.js; do node --check "$f"; done; ok "scripts parse"
bash -n "$HERE/install.sh"; ok "installer parses"

cd "$T"; git init -q; git -c user.name=t -c user.email=t@t commit -q --allow-empty -m init
git config user.name t; git config user.email t@t
bash "$HERE/install.sh" >"$LOG" 2>&1 || { cat "$LOG"; fail "install failed"; }
ok "installed into an empty project"
for p in .claude/skills/bmad .claude/skills/pipeline/SKILL.md .claude/skills/bc-refinement/SKILL.md \
         .github/skills/hgate-guide tools/pipeline/state.mjs tools/ticket-check/check.mjs \
         tools/verify-spec tools/bdd-traceability _bmad/custom/bmad-agent-po.toml \
         _bmad/custom/tintash-ticket-template.md .github/workflows/hgate-verify.yml CLAUDE.md .tintash-pipeline; do
  [ -e "$p" ] || fail "missing $p"
done; ok "expected files present"
grep -q "verify:spec -- --phase implementation" .github/workflows/hgate-verify.yml && fail "CI still uses the phase check"
grep -q "verify:tickets" .github/workflows/hgate-verify.yml || fail "CI lacks the ticket check"; ok "CI check fixed"
[ "$(grep -c '^## Tintash pipeline' CLAUDE.md)" = 2 ] || fail "CLAUDE.md Tintash sections"
[ "$(grep -c 'hGATE Project Instructions' CLAUDE.md)" = 1 ] || fail "CLAUDE.md hGATE section"; ok "CLAUDE.md sections"
npm run --silent verify:spec >/dev/null || fail "verify:spec"
npm run --silent verify:tickets >/dev/null || fail "verify:tickets"
npm test >/dev/null 2>&1 || fail "npm test"; ok "checks run"
npm run --silent pipeline | grep -q "^Stage 0: Setup" || fail "pipeline state"; ok "/pipeline state reads stage 0"

VLOG="$(mktemp)"; BEFORE="$(git status --porcelain)"
node tools/pipeline/view.mjs --no-open --port 0 >"$VLOG" 2>&1 & VPID=$!
for _ in $(seq 50); do grep -q "http://" "$VLOG" && break; sleep 0.1; done
URL="$(grep -o 'http://127.0.0.1:[0-9]*' "$VLOG" | head -1)"; [ -n "$URL" ] || { cat "$VLOG"; kill $VPID; fail "viewer did not start"; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
[ "$(code "$URL/viewer/")" = 200 ] && [ "$(code "$URL/viewer/app.js")" = 200 ] && [ "$(code "$URL/hgate/index.html")" = 200 ] || { kill $VPID; fail "viewer pages"; }
curl -s "$URL/api/snapshot" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.exit(JSON.parse(s).state.next.stage===0?0:1))' || { kill $VPID; fail "viewer snapshot"; }
[ "$(code -H 'Host: example.com' "$URL/api/snapshot")" = 403 ] && [ "$(code -X POST "$URL/api/snapshot")" = 405 ] \
  && [ "$(code --path-as-is "$URL/viewer/../../package.json")" = 404 ] || { kill $VPID; fail "viewer serves more than it should"; }
kill $VPID; rm -f "$VLOG"
[ "$(git status --porcelain)" = "$BEFORE" ] || fail "viewer changed project files"; ok "viewer serves the project read-only"

git add -A; git commit -qm install
bash "$HERE/install.sh" >/dev/null 2>&1 || fail "re-run failed"
[ -z "$(git status --porcelain)" ] || { git status --short; fail "re-run changed files"; }; ok "re-run changes nothing"
echo "All checks passed."
