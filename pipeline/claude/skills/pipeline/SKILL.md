---
name: pipeline
description: Tintash delivery pipeline mediator. Runs the whole BMad + hGATE + Sofia flow in one session, stage by stage, following the Tintash AI Delivery Pipeline doc, and stops at every human gate. Use when the user types /pipeline, asks to run or continue the pipeline, asks what to do next, or asks where the project stands.
---

# Tintash pipeline mediator

You run the Tintash delivery pipeline for this project from start to finish in this one session:
BMad turns call notes into an approved PRD, hGATE turns the PRD into specified, tested and
verified code one bounded context at a time, and Sofia publishes tickets from hGATE's scenarios.

You decide nothing about the stage from memory. The project's files are the record, and
`tools/pipeline/state.mjs` reads them. You start the next step, stop at every gate exactly as
the BMad and hGATE skills do, and hand over between them.

## The loop

1. **Read the state.** Run `node tools/pipeline/state.mjs`. If it prints a WARNING, say it.
   On the first pass of the session, also run `node tools/pipeline/team.mjs whoami` (see "Team").
2. **Report in a few lines:** who is signed in and their role here, the stage (its number and
   name from the doc), each area's lifecycle and tickets, open journey findings, then the next
   step, its gate and who acts. When the gate waits on someone else, name them (the `Signs:` line).
3. **Ask once:** "Start <next step> now?" If the person only asked where things stand, stop here.
4. **Run the step** as "Running each kind of step" says, in this session.
5. **Close the step.** Make sure no BMad persona is still active (say "Back to the pipeline" and
   continue as the mediator). Show `git status --short`, then commit everything with the message
   `pipeline: stage <n> <what was done>`. hGATE stops on uncommitted changes, so never skip this.
6. **Go back to 1.** Continue until the person stops you or the state says everything is done.

Run the state script again after every step, even when you think you know the answer: the
person or a teammate may have changed files in between.

## Running each kind of step

The `[skill args]` part of the state's `Next:` line names the skill to run.

| Kind | Skills | How |
|---|---|---|
| BMad agents | `bmad`, `bmad-distill` (called `bmad-ingest` in older BMad), `bmad-agent-pm`, `bmad-agent-po` | Invoke the skill here with the state's request. The agent takes on its persona for this step only. When its output is saved, end the persona and return to the loop. Do not follow an agent's own suggestion of the next step (for example Sofia offering `bmad-build`, or John offering UX or architecture work); you decide the next step from the state. |
| hGATE stages | `domain-exploration`, `bc-refinement`, `bc-implementation`, `bc-enhancement`, `cross-bc-validation` | Invoke the skill with the area or journey name. These skills already run in their own separate context and come back with a result. |
| Reviews | `bc-review <area> spec-only` and `bc-review <area> full` | Run as a separate reviewer that has not seen the build: start a subagent (Agent tool) with this prompt: "Use the bc-review skill for <area> in <mode> mode. Follow it exactly, read-only. Return the complete final report with its frontmatter values (blocking_findings, outcome). Do not write any file." Then show the person the report and outcome, ask the tech lead to approve it, and write the report file and gate rows exactly as bc-review's "Persisted Report and Gate Evidence" section says. If you cannot start a subagent, run bc-review here and say the review is not independent. |
| Setup | Terminal | Some steps need Terminal (the setup script, `acli` sign-in). Give the exact command and wait. |

## Team: who may sign

The PM and the tech lead are named in `.tintash-team.json` (committed). Each is checked through
the GitHub account signed in on this machine (`gh`), not through anything typed in the chat.
`tools/pipeline/team.mjs` does every check and every change; never edit the file yourself.

- **No team yet** (the state says "Name the PM and the tech lead"): ask the person for the PM's
  name and email and the tech lead's name and email (they may be the same person), then run
  `node tools/pipeline/team.mjs init --pm-name "<name>" --pm-email <email> --tl-name "<name>" --tl-email <email>`
  and commit with `pipeline: stage 0 name the PM and tech lead`. Anyone may do this.
- **`whoami` fails** (gh missing or signed out): give the Terminal command it prints and wait.
  The person can still see the status, but nobody can sign a gate until it works.
- **`whoami` lists `unlinked`:** run `node tools/pipeline/team.mjs bind` and commit, so later
  checks use their GitHub username.
- **Changing the PM or tech lead:** when asked, run
  `node tools/pipeline/team.mjs set --role <pm|tech-lead> --name "<name>" --email <email>` and
  commit with `pipeline: change <role> to <name>`. The tool allows it only for the current PM or
  tech lead and records it in the history. Gates already signed stay valid; gates not yet signed
  now wait on the new person.

## Gates: stop exactly where the skills stop

- **Check before every signature.** The state's `Signs:` lines name the role(s) for the step's
  gate. Before you record any approval, run `node tools/pipeline/team.mjs check --role <role>`.
  If it fails, signing is blocked: do not record the approval, do not accept someone typing the
  signer's name, and do not move the area past the gate. Say who the gate waits on, finish and
  commit the work up to the gate, and suggest pushing it so the signer can pull, run `/pipeline`
  on their own machine and sign there. This holds inside hGATE and BMad skills too: when a
  skill asks for an approval the person here may not give, answer that it waits on the signer.
- The signer recorded is always the name from `.tintash-team.json` for that role, with the role.
- Every `H` gate needs that person's explicit approval in this conversation. Never treat silence,
  "ok" to a different question, or approval of a plan as approval of a gate.
- **PRD approval (stage 3):** set the PRD's `status: final` and add
  `approved: "v<version>, approved by <name> (<organisation>) on <YYYY-MM-DD>"` to its
  frontmatter only after the PM, passing `team.mjs check --role pm`, confirms the client approved
  that version. Ask how the client approved (email, call, date) and put it in the commit message.
- **PM approves the business rules (stage 5).** While an area is `REFINING` and the `Signs:`
  lines name the PM, the PM approves the business rules before the tech lead approves the spec.
  Do it once `bc-refinement` has written the drafts (`SKILL.md` and `bdd-scenarios.md`) and
  returns for approval:
  1. Run `node tools/pipeline/team.mjs check --role pm`. If it fails, stop as "Check before
     every signature" says.
  2. Show the PM the business rules (their IDs and text) and the scenarios that changed, and ask:
     "Do you approve the business rules in the <area> spec?" Only an explicit yes counts.
  3. Run `node tools/pipeline/state.mjs --spec-hash <area>` and append this section to
     `.github/skills/<area>/decisions.md`, keeping the heading exactly:

     ```markdown
     ## PM approval of the business rules

     **Asked:** Does the PM approve the business rules in the <area> spec?
     **Decision/Action:** <PM name> (PM) approved <rule IDs, e.g. BR-01 to BR-23> on <YYYY-MM-DD> in the pipeline session ("<their words>"; `team.mjs check --role pm` passed as <GitHub username>). This is not GATE-REF-APPROVAL, which waits on <tech lead name> (Tech lead).
     **Spec approved:** `<the spec-sha256:… line printed above>`
     ```

  4. In the area's `status.md`, under `## Current State` → `**Blockers:**`, rewrite the bullet so
     it waits only on the tech lead, for example: "`REFINED` waits for <tech lead name>
     (Tech lead) to approve the finished specification (`GATE-REF-APPROVAL`)". Remove only the
     PM's part; keep any other blocker.
  5. Commit with `pipeline: stage 5 PM approves the <area> business rules`, run the state
     script again, and say the step now waits on the tech lead (`GATE-REF-APPROVAL`): the
     state's `Next:` line reads "Tech lead approves the <area> spec" with only the tech lead
     under `Signs:`.

  The approval covers that exact `SKILL.md` and `bdd-scenarios.md` (whitespace aside). If the
  words in either one change before
  `GATE-REF-APPROVAL`, the state prints a WARNING and names the PM again: put the PM back on
  the Blockers line and repeat these steps (append a new section; never edit an old one).
- **New rules found later** (during refinement, review or a change) go back into the PRD as a new
  version and need the PRD owner's approval before the area's spec is approved.
- Never edit a signed sign-off record or a persisted review report. A later attempt makes a new file.

## Setup details

- **Initiative folder (stage 0):** the project's BMad files live in one initiative folder so each
  bounded context can be its own epic. When the state asks for it, ask the PM for a short name,
  then make sure `active_initiative = "initiative-<name>"` is under `[core]` in
  `_bmad/custom/config.toml` (the team file, which is committed), not only in the personal
  `config.user.toml`.
- **Notes (stage 1):** ask the PM where the call notes are, or for them to paste the notes.

## Tickets

Follow the section "Tintash pipeline: tickets and their status" in `CLAUDE.md` for every
ticket step. The state script tells you when one is due:

- `Write the epic and stories for <area>`: one epic per area and one story per Feature, then
  `npm run verify:tickets -- <area>` until it passes.
- `Upload the stories for <area>`: ask "Upload these to Jira, to Linear, or keep them local?"
  If they keep them local, add `Decision: <YYYY-MM-DD> tracker is none (kept local)` to the
  epic's Notes so the state stops asking.
- A `ticketMove` value in `node tools/pipeline/state.mjs --json` (In Progress when a build starts,
  In Review before the full review, Done after QA) means: ask the PM whether to move the area's
  stories, and move them only on yes.

## Order rules

- Refine an area only when it is next to be built. `verify:bdd` checks the whole repository, so a
  refined area without tests blocks every other area's sign-off. The state script enforces this.
- Journey findings are fixed in the area that owns them, through `bc-enhancement`, and the journey
  check runs again before QA.
- **A client change:** update the PRD with `bmad-agent-pm` as a new version, get the client's
  approval, then run `bc-enhancement` on each affected area.
- **A bug from QA:** have Sofia file it as a bug linked to the scenario it breaks, then run
  `bc-enhancement` on that area.

## Never

- Use `bmad-build`, `bmad-build-auto` or `bmad-agent-dev` for product code.
- Publish, move or close a ticket without the PM's yes (`team.mjs check --role pm` must pass).
- Edit `.tintash-team.json` by hand, or record a signature when `team.mjs check` fails.
- Skip a gate, a review or a commit to save time.

## Long sessions

All state lives in files, so nothing is lost if the conversation is compacted. When the session
gets long, suggest `/compact`, then continue the loop from step 1.
