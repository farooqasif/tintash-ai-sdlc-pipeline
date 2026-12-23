# Stages

`/pipeline` works out the stage from the project's files every time it runs (it runs
`node tools/pipeline/state.mjs`; you can run the same thing in Terminal with
`npm run pipeline`). It then names the next step, asks before starting it, stops at every
approval, and commits after the step with a message like `pipeline: stage 5 ...`.

You can also run any step by hand inside Claude Code. The "By hand" lines below show what
to type. If you run steps by hand, commit after each one (in Terminal:
`git add -A && git commit -m "<what you did>"`): hGATE stops when it finds uncommitted
changes.

Stages 0–4 happen once per project. Stages 5–10 happen once per area (bounded context),
**one area at a time**. Stage 11 runs per journey, stage 12 at the end.

---

## Stage 0: Setup

**Goal:** BMad and hGATE are installed, the PM and tech lead are named, and BMad knows
where to keep this project's files.

**/pipeline does:** if BMad or hGATE is missing, it tells you to run `install.sh` in
Terminal. If the project has no team yet, it asks for the PM's and the tech lead's name and
email (they may be the same person) and saves them in `.tintash-team.json`. Whoever runs
`/pipeline` first does this. See [Roles and gates](roles-and-gates.md#who-may-sign). Then it runs BMad setup and asks you to confirm the settings. Then it asks the PM
for a short initiative name and sets `active_initiative = "initiative-<name>"` under
`[core]` in `_bmad/custom/config.toml`.

**By hand:** in Terminal, `npm run team -- init --pm-name "<name>" --pm-email <email>
--tl-name "<name>" --tl-email <email>`. Then inside Claude Code, `/bmad setup`, then `/bmad` and ask it to create an initiative and make it
active. Check that `active_initiative` is in `_bmad/custom/config.toml` (the shared,
committed file), not only in `_bmad/custom/config.user.toml` (your personal, git-ignored
file).

**Approval:** you confirm the settings; the PM names the initiative.

**Files:** `.tintash-team.json`, `_bmad/config.toml`, `_bmad/custom/config.toml`, `_bmad/scripts/`, and
`_bmad-output/initiative-<name>/`.

**Common problems:** BMad offers an update during setup. Decline it unless the pipeline
owner says otherwise; versions are pinned on purpose (see [Updating](updating.md)).

## Stage 1: Clean the notes

**Goal:** the client's call notes, emails and transcripts become one cited note.

**/pipeline does:** asks where the notes are (or for you to paste them), then runs BMad's
note skill on them.

**By hand:** `/bmad-distill` and give the note files. Older BMad builds call this skill
`/bmad-ingest`; use whichever your project has (type `/bmad-` and look at the list).

**Approval:** the PM checks the note: corrections from later emails applied, open questions
listed.

**Files:** `_bmad-output/notes/<date>-<name>.md`.

**Common problems:** a later email corrects the call, but the note keeps the old value.
Ask for the note to be fixed before going on; the PRD is written from it.

## Stage 2: Draft the PRD

**Goal:** a PRD that states the client's requirements.

**/pipeline does:** starts John (BMad's PM agent) with the note. John asks questions and
drafts the PRD.

**By hand:** `/bmad-agent-pm` and ask John to draft the PRD from the note.

**Approval:** none yet. The PM answers John's questions.

**Files:** `_bmad-output/initiative-<name>/.../prd-*.md`.

**Common problems:** the PRD lands outside the initiative folder. Check that
`active_initiative` was set in stage 0 before John started.

## Stage 3: Validate and approve the PRD

**Goal:** every open question is settled and the client has approved a version.

**/pipeline does:** has John validate the PRD and settle open questions. Once the PM
confirms the client approved that version, it sets `status: final` and adds
`approved: "v1.0, approved by <name> (<organisation>) on <YYYY-MM-DD>"` to the PRD's
frontmatter.

**By hand:** `/bmad-agent-pm` and ask John to validate the PRD. Edit the frontmatter
yourself once the client approves.

**Approval:** PM and tech lead review; the **client** approves. The PM relays the client's
approval and must name who approved.

**Files:** the PRD (updated).

**Common problems:** the stage does not move on. Both `status: final` and the `approved:`
line must be in the frontmatter.

## Stage 4: Find the areas

**Goal:** the PRD is split into areas (bounded contexts) with clear ownership.

**/pipeline does:** runs hGATE's `domain-exploration` on the PRD.

**By hand:** `/domain-exploration` and point it at the PRD.

**Approval:** **GATE-DISC-BOUNDARY**, signed by the tech lead or a technical PM.

**Files:** `docs/domain-map.md`, `docs/context-map.md`, `docs/hgate-project.json`, and one
`.github/skills/<area>/` folder per area with a `status.md` saying `DISCOVERED`.

**Common problems:** too many tiny areas. Push back before approving; each area becomes an
epic and goes through every later stage.

## Stage 5: Write the scenarios, then the spec review

**Goal:** the next area to build has approved BDD scenarios and an independent review.

**/pipeline does:** picks the next area. Runs `bc-refinement` on it. Then starts a separate
reviewer (one that has not seen the work) to run `bc-review <area> spec-only`, shows you
the report, and records it once the tech lead approves.

**By hand:** `/bc-refinement <area>`, commit, then `/bc-review <area> spec-only`. Running the
review in the same session that wrote the spec means it is not independent.

**Approval:** first the PM approves the business rules, then **GATE-REF-APPROVAL** (tech
lead or technical PM) approves the spec, then **GATE-SREV-REPORT** (tech lead) approves the
review. `/pipeline` records the PM's approval in the area's `decisions.md` under
`## PM approval of the business rules`, with a fingerprint of `SKILL.md` and
`bdd-scenarios.md` (`node tools/pipeline/state.mjs --spec-hash <area>`), and takes the PM off
the Blockers line in `status.md`. `npm run pipeline` then shows "Tech lead approves the
<area> spec", signed by the tech lead only.

**Files:** in `.github/skills/<area>/`: `SKILL.md`, `domain-model.md`, `bdd-scenarios.md`,
`decisions.md`, `status.md`, and any `*-acl.md`. The review report goes in
`docs/verification/bc-reviews/<area>/<date>-spec-only.md`.

**Common problems:**

- *Refining several areas at once.* Don't. `verify:bdd` checks the whole repo, so a refined
  area without tests blocks every other area's sign-off. `/pipeline` only refines the area
  that is next to build.
- *A business rule with no scenario.* Every core rule in the area's `SKILL.md` needs at
  least one scenario, or the full review fails much later.
- *The spec changed after the PM approved.* Any change to the words (not whitespace
  alone) means the fingerprint no longer matches, so
  `npm run pipeline` prints a WARNING and names the PM again. The PM approves the changed
  rules; `/pipeline` adds a new approval section and does not edit the old one.
- *A new rule appears.* It goes back into the PRD as a new version, and the client
  approves it, before the spec is approved.
- *No Sequelize.* hGATE's build check needs a "Sequelize Models" section in
  `domain-model.md`. If the project doesn't use Sequelize, the section says "Not used".

## Stage 6: Publish tickets

**Goal:** one epic for the area and one story per Feature, copied word for word.

**/pipeline does:** asks "Write the stories now?", has Sofia write them as local files, runs
`npm run verify:tickets -- <area>` until it passes, then asks
"Upload these to Jira, to Linear, or keep them local?".

**By hand:** `/bmad-agent-po`, then in Terminal `npm run verify:tickets -- <area>`.

**Approval:** the PM decides both questions.

**Files:** `_bmad-output/initiative-<name>/tickets/epic-<area>/...`. Details in
[Tickets](tickets.md).

## Stage 7: Build test-first

**Goal:** a plan, then failing tests for every scenario, then code.

**/pipeline does:** asks whether to move the area's stories to In Progress, then runs
`bc-implementation <area>`. hGATE checks the spec is ready to build
(**GATE-IMPL-READY**, automatic) and asks the tech lead to approve the plan.

**By hand:** in Terminal, `npm run verify:tickets -- <area> --published` (unless the PM
chose to keep tickets local), then inside Claude Code `/bc-implementation <area>`.

**Approval:** the tech lead approves the build plan.

**Files:** `test/*.spec.ts`, `src/<area>/...`.

**Common problems:** hGATE stops because of uncommitted changes. Commit, then continue.

## Stage 8: Build and sign off

**Goal:** every scenario has a passing test that names it, and the tech lead signs off.

**/pipeline does:** continues `bc-implementation` through hGATE's sign-off loop: tests run,
`verify:bdd` runs (**GATE-IMPL-BDD**, automatic), the tech lead reviews and signs off or
asks for changes.

**Approval:** **GATE-IMPL-SIGNOFF**, signed by the tech lead. hGATE may also ask about
optional business-property checks (GATE-IMPL-PROPS); declining is recorded.

**Files:** `docs/verification/bdd-signoffs/<area>/<date>-<name>.md`. A signed record is
never edited; a new attempt makes a new file. The record pins a commit, so on a hosted
repo merge with merge commits, not squash or rebase.

## Stage 9: Verify

**Goal:** an independent full review confirms the code matches the spec.

**/pipeline does:** asks whether to move the stories to In Review, then starts a separate
reviewer for `bc-review <area> full`, shows the report and records it once the tech lead
approves.

**By hand:** `/bc-review <area> full`.

**Approval:** **GATE-VER-REPORT**, signed by the tech lead.

**Files:** `docs/verification/bc-reviews/<area>/<date>-full.md`. The area becomes `VERIFIED`.

**Common problems:** the review fails on a requirement with no scenario. That goes to
stage 10.

## Stage 10: Iterate

**Goal:** changes, bugs and findings are made through the spec, not around it.

**/pipeline does:** runs `bc-enhancement <area>` when a full review failed, a journey check
found a problem, the client changed something, or QA found a bug. Afterwards Sofia updates
the affected stories.

**By hand:** `/bc-enhancement <area>` and describe the change.

**Approval:** the tech lead approves the plan and signs off the tests (GATE-IMPL-SIGNOFF
again, on `CHANGING -> IMPLEMENTED`). Then a new full review (stage 9).

- *Client change:* update the PRD with John as a new version, get the client's approval,
  then run `bc-enhancement` on each affected area.
- *QA bug:* Sofia files a bug linked to the scenario it breaks, then `bc-enhancement`.

## Stage 11: Validate the journey

**Goal:** areas that are each `VERIFIED` actually work together.

**/pipeline does:** when every area in a journey is `VERIFIED`, runs
`cross-bc-validation <journey>`. Findings go back to stage 10 in the area that owns them,
then the journey is checked again.

**By hand:** `/cross-bc-validation <journey>` (journey IDs are in `docs/context-map.md`).

**Approval:** the tech lead confirms the journey.

**Files:** `docs/features/<journey>/validation.md`.

**Common problems:** each area passes on its own but nothing connects them at runtime.
This is common; it's why this check runs before QA.

## Stage 12: Done

**Goal:** QA has checked staging and the stories are closed.

**/pipeline does:** asks "Has QA checked staging?" and marks the stories Done only on yes.
When everything is verified and closed, it says so. New work starts with a client change or
a bug.

**Approval:** QA confirms staging; the PM closes the stories.
