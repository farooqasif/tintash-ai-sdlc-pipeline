#!/usr/bin/env bash
# Installs the Tintash delivery pipeline (BMad -> hGATE -> Sofia, run by /pipeline)
# into a project folder, for Claude Code.
#
# Usage:  bash install.sh [project-folder]      (default: the current folder)
#
# Safe to re-run. BMad and hGATE files that already exist are kept. The pipeline's own
# files (the /pipeline skill, its tools and the Tintash section of CLAUDE.md) are updated
# to this repo's version. Team-editable files (Sofia's rules) are only added if missing.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PIPELINE_VERSION="$(cat "$HERE/VERSION")"
BMAD_VERSION="${BMAD_VERSION:-7.2.1}"
# The BMad installer fetches skills from GitHub, so the npm version alone does not pin them.
BMAD_REF="${BMAD_REF:-2047f07bc848a1f92fa28790237092cf3d260427}"
HGATE_REPO="${HGATE_REPO:-https://github.com/mali-tintash/hgate}"
HGATE_REF="${HGATE_REF:-befc0330301ecc853d050235d06fe26102df7d6c}"
P="$HERE/pipeline"

die() { echo "ERROR: $*" >&2; exit 1; }
TARGET="${1:-.}"
[ -d "$TARGET" ] || die "Folder not found: $TARGET"
cd "$TARGET"
[ "$(pwd -P)" != "$HERE" ] || die "Run this for a project folder, not inside the pipeline repo itself."
for c in git node npm uv; do command -v "$c" >/dev/null || die "$c is not installed. On a Mac run: brew install node uv git"; done
command -v gh >/dev/null || echo "NOTE: the GitHub CLI (gh) is not installed. The PM and tech lead need it to sign gates. On a Mac run: brew install gh && gh auth login"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || die "Node 22 or higher is needed. You have $(node -v). Run: brew upgrade node"
[ "$(pwd -P)" != "$(cd ~ && pwd -P)" ] || die "That is your home folder. Give the project folder instead."
git rev-parse --show-toplevel >/dev/null 2>&1 || git init -q
[ "$(git rev-parse --show-toplevel)" = "$(pwd -P)" ] || die "Use the root folder of the Git project."
[ -z "$(git status --porcelain | grep -v "\.DS_Store$" || true)" ] || die "Save your current changes first:  git add -A && git commit -m \"save work\""

echo "Tintash delivery pipeline $PIPELINE_VERSION -> $(pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

INSTALLED_BMAD=""; INSTALLED_HGATE=""
echo "1/7 BMad $BMAD_VERSION (skills ${BMAD_REF:0:7})"
if [ -d .claude/skills/bmad ]; then echo "    already here, kept"
else INSTALLED_BMAD=1; npx -y "bmad-method@$BMAD_VERSION" install -m "method#$BMAD_REF" -t claude-code -y </dev/null >"$TMP/bmad.log" 2>&1 || { tail -20 "$TMP/bmad.log"; die "BMad did not install."; }
fi

echo "2/7 hGATE ${HGATE_REF:0:7}"
mkdir -p "$TMP/hgate" && git -C "$TMP/hgate" init -q
git -C "$TMP/hgate" fetch -q --depth 1 "$HGATE_REPO" "$HGATE_REF" || die "Could not download hGATE from $HGATE_REPO."
git -C "$TMP/hgate" checkout -q FETCH_HEAD
SRC="$TMP/hgate"
mkdir -p .github/skills .claude/skills tools docs
for d in "$SRC"/skills/*/; do
  n="$(basename "$d")"
  [ -e ".github/skills/$n" ] || { cp -R "${d%/}" .github/skills/; INSTALLED_HGATE=1; }
  [ -e ".claude/skills/$n" ] || ln -s "../../.github/skills/$n" ".claude/skills/$n"
done
for t in bdd-traceability verify-spec shared project-projection project-status gherkin-viewer business-verification; do
  if [ ! -e "tools/$t" ]; then
    cp -R "$SRC/tools/$t" tools/
    rm -rf "tools/$t/tests"; rm -f tools/"$t"/*.test.js
  fi
done
for f in change-classification.md hgate-project.schema.json; do [ -e "docs/$f" ] || cp "$SRC/docs/$f" docs/; done

echo "3/7 Sofia's Tintash rules"
mkdir -p _bmad/custom/trackers
for f in bmad-agent-po.toml tintash-ticket-template.md; do
  if [ ! -e "_bmad/custom/$f" ]; then cp "$P/bmad-custom/$f" "_bmad/custom/$f"
  elif ! cmp -s "$P/bmad-custom/$f" "_bmad/custom/$f"; then echo "    _bmad/custom/$f differs from this version; kept yours (compare with $P/bmad-custom/$f)"
  fi
done

echo "4/7 /pipeline mediator and checks"
mkdir -p .claude/skills/pipeline tools/pipeline tools/ticket-check
cp "$P/claude/skills/pipeline/SKILL.md" .claude/skills/pipeline/SKILL.md
cp "$P/tools/pipeline/state.mjs" tools/pipeline/state.mjs
cp "$P/tools/pipeline/team.mjs" tools/pipeline/team.mjs
cp "$P/tools/ticket-check/check.mjs" tools/ticket-check/check.mjs

echo "5/7 package.json, tests and .gitignore"
[ -f package.json ] || npm init -y >/dev/null
npm pkg set \
  "scripts.verify:spec=node tools/verify-spec/verify.mjs --root ." \
  "scripts.verify:bdd=node tools/bdd-traceability/verify.mjs --root ." \
  "scripts.verify:tickets=node tools/ticket-check/check.mjs" \
  "scripts.verify:properties=node tools/business-verification/verify.mjs --root ." \
  "scripts.pipeline=node tools/pipeline/state.mjs" \
  "scripts.team=node tools/pipeline/team.mjs" \
  "scripts.project:sync=node tools/project-projection/generate.mjs --root ." \
  "scripts.project:check=node tools/project-projection/generate.mjs --root . --check" \
  "scripts.project:status=node tools/project-status/generate.mjs --root ."
cur_test="$(npm pkg get scripts.test 2>/dev/null | tr -d '"')"
if [ -z "$cur_test" ] || [ "$cur_test" = "{}" ] || echo "$cur_test" | grep -q "no test specified"; then
  echo "    no test runner found: adding TypeScript and Jest"
  npm install --save-dev typescript@5 jest@29 ts-jest@29 @types/jest@29 @types/node@22 --no-fund --no-audit --loglevel=error >/dev/null
  [ -e jest.config.js ] || printf '%s\n' "module.exports = { preset: 'ts-jest', testEnvironment: 'node' };" > jest.config.js
  [ -e tsconfig.json ] || printf '%s\n' '{ "compilerOptions": { "target": "ES2020", "module": "commonjs", "strict": true, "esModuleInterop": true, "skipLibCheck": true, "types": ["jest", "node"] }, "include": ["src", "test"] }' > tsconfig.json
  npm pkg set "scripts.test=jest --passWithNoTests"
  mkdir -p src test
elif [ ! -d node_modules/typescript ]; then
  npm install --save-dev typescript@5 --no-fund --no-audit --loglevel=error >/dev/null
fi
for l in node_modules/ .hgate/ .DS_Store "_bmad/custom/*.user.toml"; do
  grep -qxF "$l" .gitignore 2>/dev/null || printf '%s\n' "$l" >> .gitignore
done

echo "6/7 CI check"
# hGATE's template, with its readiness-check bug fixed (that check fails once any area is built)
if [ ! -e .github/workflows/hgate-verify.yml ]; then
  mkdir -p .github/workflows
  CI_SRC="$SRC/templates/ci/hgate-verify.yml" node -e '
    const fs = require("fs");
    let s = fs.readFileSync(process.env.CI_SRC, "utf8").replace(/verify:spec -- --phase implementation/g, "verify:spec");
    s = s.replace(/^      - run: npm test$/m, "      - run: npm test\n      - name: Tickets match the scenarios\n        run: npm run --silent verify:tickets");
    fs.writeFileSync(".github/workflows/hgate-verify.yml", s);' 
fi

echo "7/7 CLAUDE.md"
HGATE_TEMPLATE="$SRC/templates/CLAUDE.hgate.md" TINTASH_SECTION="$P/claude-md/tintash-pipeline.md" node - <<'JS'
const fs = require('fs');
let s = fs.existsSync('CLAUDE.md') ? fs.readFileSync('CLAUDE.md', 'utf8') : (fs.existsSync('AGENTS.md') ? '@AGENTS.md\n' : '');
if (!s.includes('hGATE Project Instructions')) s = s.replace(/\s*$/, '\n\n') + fs.readFileSync(process.env.HGATE_TEMPLATE, 'utf8');
// replace every "## Tintash pipeline..." section with the current version
s = s.replace(/\n## Tintash pipeline[^\n]*\n[\s\S]*?(?=\n## (?!Tintash pipeline)|$)/g, '').replace(/\s*$/, '\n');
s += '\n' + fs.readFileSync(process.env.TINTASH_SECTION, 'utf8').replace(/^\s+/, '');
fs.writeFileSync('CLAUDE.md', s);
JS

# Record what is installed: BMad and hGATE versions change only when they were installed now
prev() { grep "^$1=" .tintash-pipeline 2>/dev/null | cut -d= -f2-; }
B="$( [ -n "$INSTALLED_BMAD" ] && echo "$BMAD_VERSION (skills $BMAD_REF)" || prev bmad )"
H="$( [ -n "$INSTALLED_HGATE" ] && echo "$HGATE_REF" || prev hgate )"
printf 'pipeline=%s\nbmad=%s\nhgate=%s\n' "$PIPELINE_VERSION" "${B:-installed before the pipeline, version not recorded}" "${H:-installed before the pipeline, version not recorded}" > .tintash-pipeline

echo
echo "Done. Next:"
echo "  git add -A && git commit -m \"chore: install Tintash pipeline $PIPELINE_VERSION\""
echo "  claude        then type  /pipeline"
