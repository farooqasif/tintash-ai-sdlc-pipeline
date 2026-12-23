#!/usr/bin/env bash
# Installs the pipeline into a throwaway empty project and checks the result.
# Usage: bash tests/self-test.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
T="$(mktemp -d)"; LOG="$(mktemp)"; trap 'rm -rf "$T" "$LOG"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "ok   $*"; }

for f in "$HERE"/pipeline/tools/*/*.mjs; do node --check "$f"; done; ok "scripts parse"
bash -n "$HERE/install.sh"; ok "installer parses"
bash "$HERE/tests/team-test.sh" >/dev/null || { bash "$HERE/tests/team-test.sh"; fail "team checks"; }; ok "team checks"

cd "$T"; git init -q; git -c user.name=t -c user.email=t@t commit -q --allow-empty -m init
git config user.name t; git config user.email t@t
bash "$HERE/install.sh" >"$LOG" 2>&1 || { cat "$LOG"; fail "install failed"; }
ok "installed into an empty project"
for p in .claude/skills/bmad .claude/skills/pipeline/SKILL.md .claude/skills/bc-refinement/SKILL.md \
         .github/skills/hgate-guide tools/pipeline/state.mjs tools/pipeline/team.mjs tools/ticket-check/check.mjs \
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
npm run --silent pipeline | grep -q "^Next: Name the PM and the tech lead" || fail "pipeline state"; ok "/pipeline state asks for the team first"

git add -A; git commit -qm install
bash "$HERE/install.sh" >/dev/null 2>&1 || fail "re-run failed"
[ -z "$(git status --porcelain)" ] || { git status --short; fail "re-run changed files"; }; ok "re-run changes nothing"
echo "All checks passed."
