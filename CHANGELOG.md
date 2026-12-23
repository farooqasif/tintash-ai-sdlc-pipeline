# Changelog

All notable changes to the Tintash delivery pipeline. Versions follow `VERSION`.

## 1.1.0 (2026-12-23)

### Added

- **Named signers.** Each project names a PM and a tech lead in `.tintash-team.json`
  (committed). Whoever runs `/pipeline` first names them; they may be the same person.
- `tools/pipeline/team.mjs` (`npm run team`): `init`, `set`, `bind`, `whoami`, `check` and
  `show`. It checks who you are through the GitHub account signed in on the machine (`gh`),
  and that you have write access to the repo on GitHub.
- `/pipeline` blocks signing a gate unless you hold its role, says who the gate waits on, and
  lets that person sign from their own clone. The state script prints a `Signs:` line naming them.
- The PM or the tech lead can change either role. Each change is kept in the file's history;
  gates not yet signed move to the new person.
- **PM approval of the business rules (stage 5) is its own step.** `/pipeline` records it in
  the area's `decisions.md` under `## PM approval of the business rules`, with a fingerprint
  of `SKILL.md` and `bdd-scenarios.md` (`node tools/pipeline/state.mjs --spec-hash <area>`),
  and takes the PM off the area's Blockers line. The state then shows "Tech lead approves the
  <area> spec", signed by the tech lead only. If the words in either file change afterwards (whitespace
  aside), the state warns and asks the PM again.
- **Repos on Bitbucket or other hosts.** Identity is still checked through GitHub; write
  access is checked only for GitHub repos. A project with no remote yet can sign with a
  warning that write access wasn't checked.
- `tests/team-test.sh`: offline checks with a fake `gh`, also run by `tests/self-test.sh`.

### What you need to do

- Install and sign in to the GitHub CLI: `brew install gh`, `gh auth login`, and
  `gh auth refresh -h github.com -s user:email`.
- Update each project (re-run `install.sh` and commit). On its next `/pipeline` run it asks
  once for the PM and tech lead.
- Where hGATE allows a Technical PM to sign, the pipeline now asks the tech lead. If your PM
  is the technical lead, name them as tech lead too.

## 1.0.0 (2026-12-23)

First release.

### Contents

- `install.sh`: adds the pipeline to a new or existing project. Needs Node 22+, uv, git
  and npm, and a clean Git working tree. Safe to re-run.
- BMad Method `bmad-method` 7.2.1 with skills pinned to BMAD-METHOD commit `2047f07` (call notes with `bmad-distill`, PRD with John, Sofia for tickets).
- hGATE at commit `befc033` (`befc0330301ecc853d050235d06fe26102df7d6c`): skills, checks
  (`verify:spec`, `verify:bdd`, `project:check`, `project:status`) and the viewer, with its
  review process unchanged.
- `/pipeline` mediator skill (`.claude/skills/pipeline/SKILL.md`): runs stages 0–12 in one
  Claude Code session, stops at every gate, runs reviews as a separate reviewer, commits
  after each step.
- `tools/pipeline/state.mjs` (`npm run pipeline`): works out the stage and next step from
  the project's files.
- `tools/ticket-check/check.mjs` (`npm run verify:tickets`): checks stories copy hGATE's
  scenarios word for word; `--published` also checks they were sent to the tracker.
- Sofia's Tintash rules (`_bmad/custom/bmad-agent-po.toml`) and story template
  (`_bmad/custom/tintash-ticket-template.md`): one epic per area, one story per Feature,
  scenarios copied word for word; publishing to Jira (`acli`) or Linear (MCP server), or
  kept local.
- A Tintash section for `CLAUDE.md`, added after hGATE's project instructions.
- GitHub Actions check (`.github/workflows/hgate-verify.yml`) from hGATE's template, using
  plain `verify:spec` and adding `verify:tickets`.
- TypeScript and Jest for projects with no test runner.
- `tests/self-test.sh` and a `self-test` GitHub check that install into an empty project.
- Documentation in `README.md` and `docs/`, and sample client notes in `examples/`
  (Brightdesk room booking, Kestrel Home partial refunds).
