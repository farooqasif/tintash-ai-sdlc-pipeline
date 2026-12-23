#!/usr/bin/env bash
# Checks tools/pipeline/team.mjs and the team part of state.mjs with a fake `gh`.
# Usage: bash tests/team-test.sh      (offline; no GitHub account needed)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "ok   $*"; }

# A fake gh: FAKE_LOGIN, FAKE_EMAILS (comma-separated; empty = GitHub hides them), FAKE_PERM
mkdir -p "$T/bin" "$T/p"
cat > "$T/bin/gh" <<'SH'
#!/usr/bin/env bash
[ "$1" = "--version" ] && { echo "gh fake"; exit 0; }
[ -n "${FAKE_LOGIN:-}" ] || { echo "not logged in" >&2; exit 1; }
case "$2" in
  user) echo "$FAKE_LOGIN " ;;
  user/emails) [ -n "${FAKE_EMAILS:-}" ] || { echo "needs user:email scope" >&2; exit 1; }; echo "$FAKE_EMAILS" | tr ',' '\n' ;;
  repos/*/permission) [ "${FAKE_PERM:-write}" = none ] && { echo "404" >&2; exit 1; }; echo "${FAKE_PERM:-write}" ;;
  *) exit 1 ;;
esac
SH
chmod +x "$T/bin/gh"
export PATH="$T/bin:$PATH"
cd "$T/p"; git init -q; git remote add origin https://github.com/acme/demo.git
mkdir -p tools/pipeline
cp "$HERE/pipeline/tools/pipeline/team.mjs" "$HERE/pipeline/tools/pipeline/state.mjs" tools/pipeline/
team() { node tools/pipeline/team.mjs "$@"; }
as() { FAKE_LOGIN="$1" FAKE_EMAILS="$2" FAKE_PERM="${3:-write}" "${@:4}"; }
said() { "$@" 2>&1 || true; }   # output of a command that is expected to fail

node tools/pipeline/state.mjs | grep -q "^Stage 0: Setup" || fail "state without install"
team show | grep -q "No team yet" || fail "show without team"; ok "no team yet"

FAKE_LOGIN= team init --pm-name F --pm-email f@x.com --tl-name A --tl-email a@x.com 2>/dev/null && fail "init without GitHub sign-in"
as farooq f@x.com write team init --pm-name "Farooq" --pm-email f@x.com --tl-name "Ali" --tl-email a@x.com >/dev/null
grep -q '"github": "farooq"' .tintash-team.json || fail "PM not linked on init"
as farooq f@x.com write team init --pm-name X --pm-email x@x.com --tl-name Y --tl-email y@x.com 2>/dev/null && fail "second init"
ok "first run names the team and links the PM"

as farooq f@x.com write team check --role pm >/dev/null || fail "PM check"
said as farooq f@x.com write team check --role tech-lead | grep -q "waits on Ali" || fail "PM signing tech lead gate"
as dev d@x.com write team check --role tech-lead 2>/dev/null && fail "developer signed"
ok "only the PM signs PM gates"

said as ali "" write team check --role tech-lead | grep -q "gh auth refresh" || fail "hidden emails hint"
said as ali a@x.com none team check --role tech-lead | grep -q "write access" || fail "no repo access"
as ali a@x.com write team whoami --json | grep -q '"unlinked": \[' || fail "whoami"
as ali a@x.com write team bind >/dev/null; grep -q '"github": "ali"' .tintash-team.json || fail "bind"
as ali "" write team check --role tech-lead >/dev/null || fail "tech lead check by username"
ok "tech lead matched by email, linked, then by username"

as dev d@x.com write team set --role tech-lead --name D --email d@x.com 2>/dev/null && fail "developer changed the team"
as ali a@x.com write team set --role tech-lead --name "Sara" --email s@x.com >/dev/null
as ali a@x.com write team check --role tech-lead 2>/dev/null && fail "old tech lead still signs"
as sara s@x.com write team check --role tech-lead >/dev/null || fail "new tech lead"
as sara s@x.com write team set --role pm --name "Sara" --email s@x.com >/dev/null
as sara s@x.com write team check --role pm >/dev/null || fail "PM and tech lead the same person"
[ "$(grep -c '"change"' .tintash-team.json)" = 4 ] || fail "history entries"
team show | grep -q "Tech lead changed from Ali" || fail "history shows the change"
ok "PM or tech lead change roles; history kept; one person may hold both"

git remote set-url origin git@bitbucket.org:acme/demo.git
as sara s@x.com write team check --role pm | grep -q "not on GitHub, so write access was not checked" || fail "Bitbucket: signer allowed, with a note"
as dev d@x.com write team check --role pm 2>/dev/null && fail "Bitbucket: identity still checked through GitHub"
FAKE_LOGIN= team check --role pm 2>/dev/null && fail "Bitbucket: GitHub sign-in still needed"
node tools/pipeline/state.mjs | grep -q "^Team: .*repo is not on GitHub" || fail "state notes the repo is not on GitHub"
git remote remove origin
said as sara s@x.com write team check --role pm | grep -q "no remote yet" || fail "no remote: warn and allow"
as sara s@x.com write team check --role pm >/dev/null || fail "no remote must still allow"
git remote add origin https://github.com/acme/demo.git
ok "other hosts: identity through GitHub, access not checked; no remote yet warns"
# state.mjs names the signers once the team exists (a minimal project at stages 3 and 4)
mkdir -p .claude/skills/bmad .claude/skills/hgate-guide tools/verify-spec _bmad/custom _bmad-output/initiative-x
touch _bmad/config.toml; printf '[core]\nactive_initiative = "initiative-x"\n' > _bmad/custom/config.toml
printf -- '---\ntemplate: prd\nstatus: draft\n---\n# PRD\n' > _bmad-output/initiative-x/prd.md
out="$(node tools/pipeline/state.mjs)"
echo "$out" | grep -q "^Stage 3" || fail "stage 3"
echo "$out" | grep -q "^Signs: PM Sara <s@x.com>" || fail "stage 3 signer"
echo "$out" | grep -q "^Signs: Tech lead" && fail "stage 3 asks the tech lead"
printf -- '---\ntemplate: prd\nstatus: final\napproved: "v1.0, approved by C (Client) on 2026-12-01"\n---\n# PRD\n' > _bmad-output/initiative-x/prd.md
out="$(node tools/pipeline/state.mjs)"
echo "$out" | grep -q "^Stage 4" || fail "stage 4"
echo "$out" | grep -q "^Signs: Tech lead Sara <s@x.com>" || fail "stage 4 signer"
echo "$out" | grep -q "^Signs: PM" && fail "stage 4 asks the PM"
rm .tintash-team.json; node tools/pipeline/state.mjs | grep -q "Name the PM and the tech lead" || fail "state asks for the team"
ok "state names who signs, and asks for a team when there is none"
echo "All team checks passed."
