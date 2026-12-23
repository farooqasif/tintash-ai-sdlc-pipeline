# Changelog

All notable changes to the Tintash delivery pipeline. Versions follow `VERSION`.

## Unreleased

### Added

- Pipeline viewer (`npm run pipeline:view`, `tools/pipeline/view.mjs` and
  `tools/pipeline/viewer/`): one browser page for the whole flow. The **Pipeline** tab
  shows the next step, who acts and the approval it waits for. It shows BMad's notes, PRD
  and client approval, then each area's scenarios, spec review, tickets, build and full
  review with hGATE's gate progress and blockers, then the journey checks and QA. The
  **Board**, **Project** and **Scenarios** tabs are hGATE's own viewer, loaded with the
  project without picking a folder. The page is served on `127.0.0.1` only, reads the
  project on every Refresh and changes no project file.
- `npm run pipeline -- --json` now includes each area's and journey's name.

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
