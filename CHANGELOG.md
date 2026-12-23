# Changelog

All notable changes to the Tintash delivery pipeline. Versions follow `VERSION`.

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
