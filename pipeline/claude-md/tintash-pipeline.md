## Tintash pipeline: who does what

- Run the whole flow with `/pipeline`. It works out the stage from the project's files
  (`node tools/pipeline/state.mjs`), starts the next step and stops at every gate.
- BMad covers call notes to the approved PRD. hGATE covers everything after it.
  The PRD in `_bmad-output/` is input to hGATE, not the behavioural specification.
- Do not start `domain-exploration` until the user confirms the PRD is approved.
- Do not use `bmad-build`, `bmad-build-auto` or `bmad-agent-dev` for product code.
  Use `bc-implementation` for a new bounded context, `bc-enhancement` for a built one.
- Sofia (`bmad-agent-po`) only publishes copies of the approved scenarios.
  Check them with `npm run verify:tickets`.
- A business rule discovered while writing scenarios goes back to the PRD owner
  for confirmation before it is approved.
- If the PRD and an approved specification disagree, stop and ask.
- Only the PM and the tech lead named in `.tintash-team.json` sign gates, each checked through
  the GitHub account signed in on this machine. Before recording any approval, run
  `node tools/pipeline/team.mjs check --role <pm|tech-lead>`. If it fails, do not record the
  approval or accept a typed name: say the gate waits on that person and stop at the gate.
  Never edit `.tintash-team.json` by hand; use `team.mjs init`, `set` or `bind`.
- Keep BMad's planning files in an initiative folder (`_bmad-output/initiative-<slug>/`)
  so each bounded context can be its own epic. Set `active_initiative` to it before
  the PRD is written.
- Every core business rule in a bounded context's `SKILL.md` needs at least one
  scenario before the context is approved.
- Refine a bounded context only when it is next to be built: `verify:bdd` checks
  the whole repository, so a refined context without tests blocks every sign-off.
- `verify:spec --phase implementation` needs a "Sequelize Models" section in
  `domain-model.md` that says tenant or public schema. If the project has no
  Sequelize, write that section saying so.
- Run `cross-bc-validation` for each journey before QA. Its findings block release.

## Tintash pipeline: tickets and their status

These steps run in the main session, after a forked hGATE skill has returned.
Each one needs the PM's yes in this conversation. Never publish or move a ticket
without it. Use the `bmad-agent-po` skill for every tracker change.

1. **Spec approved: write the stories.** When a bounded context reaches `REFINED`
   or `SPEC_REVIEWED`, ask: "Write the stories for <bc> now?" On yes: create or
   update one epic for the bounded context and one story per Feature as local
   files, run `npm run verify:tickets -- <bc>` until it passes, and show the PM
   the list.
   **Then ask where to upload them:** "Upload these to Jira, to Linear, or keep
   them local for now?" Ask this even when only one tracker is set up.
   - If the epic's Notes already have a `Decision: tracker is ...` line, the
     bounded context was published before. Say which tracker it uses and offer
     only that one or keep local. Never move a published epic to the other tracker.
   - Each tracker's settings live in `_bmad/custom/trackers/<jira|linear>.toml`.
     Before publishing, copy the chosen one to
     `_bmad/custom/ticketing-store-config.toml`.
   - If the chosen tracker has no settings file yet, run Sofia's store setup for
     it, then save a copy of `_bmad/custom/ticketing-store-config.toml` as its
     settings file.
   - Publish, then add `Decision: <date> tracker is <Jira|Linear> (<project or team key>)`
     to the epic's Notes. Use the same tracker for every later status change.
2. **Before building.** Before `bc-implementation` or a behavioural
   `bc-enhancement`, run `npm run verify:tickets -- <bc> --published`. If it fails,
   stop and offer step 1. Continue without tickets only if the PM says so, and
   record that in the bounded context's `decisions.md`.
3. **Build starts.** Ask whether to move the bounded context's stories to In Progress.
4. **Implemented.** When the bounded context reaches `IMPLEMENTED`, name the BDD
   sign-off record and ask whether to move the stories it fully covers to In Review.
5. **Verified.** When `bc-review full` passes and the bounded context reaches
   `VERIFIED`, ask whether QA has checked staging. If yes, ask whether to mark the
   covered stories Done. If not, keep them in In Review and say they wait for QA.
6. **Changed.** After a `bc-enhancement`, update the affected stories from
   `bdd-scenarios.md`, reopen any Done story whose scenarios changed, and run
   `npm run verify:tickets -- <bc> --published` before reporting the change complete.
