# Roles and gates

A gate is a point where a named person must approve before the work moves on. `/pipeline`
stops at every gate and asks the right person by name and role. It never treats silence,
an "ok" to a different question, or approval of a plan as approval of a gate.

The PRD approval is a BMad step. All the other gates are hGATE's own, used unchanged. hGATE
records each one as a row in the area's `.github/skills/<area>/status.md`, under
**Gate Evidence**, with the signer's name, role and date.

## Who may sign

Each project names one **PM** and one **tech lead** in `.tintash-team.json`, a committed file.
They may be the same person. `/pipeline` checks who you are through the GitHub account signed
in on your machine (the `gh` command), not through a name typed in the chat.

- **First run.** Whoever runs `/pipeline` first gives the PM's and the tech lead's name and
  email. Projects that started before version 1.1.0 are asked once, on their next run.
- **Matching you.** The first time a named person runs `/pipeline`, it matches their email to
  their GitHub account and saves their GitHub username. After that it checks the username.
  If GitHub keeps your email private, run `gh auth refresh -h github.com -s user:email` once.
- **Signing.** Before every approval, `/pipeline` checks that you hold that gate's role and have
  write access to the repo on GitHub. If not, signing is blocked: you still see the status and
  can run the work up to the gate, and `/pipeline` says who the gate waits on. Commit and push,
  and that person pulls, runs `/pipeline` on their own machine and signs.
- **Changing the team.** The current PM or the current tech lead can change either role:
  ask `/pipeline`, or in Terminal run
  `npm run team -- set --role <pm|tech-lead> --name "<name>" --email <email>`. Each change is
  kept in the file's history. Gates already signed stay valid; gates not yet signed now wait on
  the new person.
- **See the team:** `npm run team` (the team and its history) or `npm run team -- whoami`
  (who you are signed in as, and your roles here).

Where hGATE lets a **Technical PM** sign (GATE-DISC-BOUNDARY, GATE-REF-APPROVAL), the pipeline
asks the tech lead. If your PM is the project's technical lead, name them as tech lead too.

**Repos not on GitHub.** Identity is always checked through GitHub, even when the project's
repo is on Bitbucket or another host, so the PM and tech lead need a GitHub account and `gh`
signed in. Write access to the repo is checked only on GitHub; on another host it's skipped,
but pushing the sign-off still needs write access there. A project with no remote yet (a
practice project, or early work before the first push) can sign, with a warning that write
access was not checked.

This check is a guide, not a lock: someone could edit `.tintash-team.json` by hand or skip
`/pipeline`. To enforce it, protect the main branch on GitHub and add a `CODEOWNERS` entry that
needs the tech lead's review for `docs/verification/` and `.github/skills/*/status.md`. On
Bitbucket, use branch permissions and required approvers for the same purpose.

## Gate list

hGATE has three kinds of gate: **H** (a person approves), **D** (a check runs and passes),
and **R** (facts recorded, no approval). hGATE's signer roles are **Tech lead**,
**Technical PM** and **Product owner**.

| Gate | When | Kind | Who signs | Evidence |
|---|---|---|---|---|
| PRD approval (BMad) | Stage 3 | Person | Client approves; PM records it | PRD frontmatter: `status: final` and `approved: "v1.0, approved by <name> (<org>) on <date>"` |
| GATE-DISC-BOUNDARY | Area found (`DISCOVERED`) | H | Tech lead or Technical PM | Area in `docs/domain-map.md` and `docs/context-map.md` |
| GATE-REF-SPEC | `REFINING -> REFINED` | D | – | `verify-spec` passes |
| GATE-REF-APPROVAL | `REFINING -> REFINED` | H | Tech lead or Technical PM | The approved spec files |
| GATE-SREV-REPORT | `REFINED -> SPEC_REVIEWED` | H | Tech lead | `docs/verification/bc-reviews/<area>/<date>-spec-only.md`, no open blocking findings |
| GATE-IMPL-READY | Build starts (`IMPLEMENTING`) | D | – | `verify-spec --phase implementation` passes |
| GATE-IMPL-BDD | Build done (`IMPLEMENTED`) | D | – | `verify:bdd` passes |
| GATE-IMPL-SIGNOFF | Build done (`IMPLEMENTED`) | H | Tech lead | `docs/verification/bdd-signoffs/<area>/<date>-<name>.md` |
| GATE-IMPL-PROPS | Build done (optional) | H | Tech lead | Business-property sign-off, or the decline recorded in `decisions.md` |
| GATE-VER-REPORT | `IMPLEMENTED -> VERIFIED` | H | Tech lead | `docs/verification/bc-reviews/<area>/<date>-full.md`, no open blocking findings |
| GATE-BLOCK | Area blocked | R | – | Blocker, owner, return state |
| GATE-DEPR | Area retired | H | Tech lead or Product owner | Decision or ADR |
| GATE-PROJ-SYNC | Every move | D | – | `npm run project:check` in sync |

The build-done gates apply again after every change (`CHANGING -> IMPLEMENTED`). The full
gate catalogue is in `.github/skills/hgate-guide/references/lifecycle-gates.md` in your
project.

## Area lifecycle

```text
DISCOVERED -> REFINING -> REFINED -> SPEC_REVIEWED -> IMPLEMENTING -> IMPLEMENTED -> VERIFIED
                                                                         ^             |
                                                                         +- CHANGING <-+
```

`CHANGING` is used for every enhancement, bug fix or review finding. An area can also be
`BLOCKED` or `DEPRECATED`.

## Roles

### Client

- Answers questions through the PM.
- **Approves the PRD**, by version. A later change (or a new rule found during scenarios)
  means a new PRD version and a new approval.
- Never signs in to the project or Claude Code. The PM relays the approval.
- The PM's GitHub account must pass the check when the approval is recorded.

### PM

- Named in `.tintash-team.json`; checked through their GitHub account.
- Provides the call notes and answers John's questions (stages 1–2).
- Gets the client's approval and tells `/pipeline` who approved which version (stage 3).
- Approves the business rules once the scenarios are drafted (stage 5), before the tech lead
  approves the spec. `/pipeline` records it in the area's `decisions.md`; if the rules or
  scenarios change afterwards, the PM approves again. If the PM is also the
  project's **Technical PM**, they may sign GATE-DISC-BOUNDARY and GATE-REF-APPROVAL.
- Decides on tickets: write them, upload to Jira or Linear or keep local, and every status
  move ([Tickets](tickets.md)).
- Closes stories only after QA confirms staging.

### Tech lead

- Named in `.tintash-team.json`; checked through their GitHub account. Signs from their own
  clone of the project.
- Reviews the PRD with the PM before it goes to the client.
- Signs GATE-DISC-BOUNDARY, GATE-REF-APPROVAL, GATE-SREV-REPORT, GATE-IMPL-SIGNOFF,
  GATE-IMPL-PROPS (if used), GATE-VER-REPORT, and confirms each journey check.
- Approves build plans and enhancement plans.
- Is the only one who can waive a gate (hGATE records waivers with the tech lead's name).

### Developer

- Runs the build stages in Claude Code (`/pipeline`, or `/bc-implementation` and
  `/bc-enhancement` by hand), reads the tests and code, and fixes what the tech lead asks.
- Does not sign the tech lead's gates; `/pipeline` blocks it. A developer may run the steps;
  the sign-off is a separate person's decision. Developers are not named in the team file.
- Never builds product code with BMad's build agents (`bmad-build`, `bmad-build-auto`,
  `bmad-agent-dev`). Code goes through hGATE.

### QA

- Tests on staging after the area is `VERIFIED` and its journey has passed.
- Confirms to the PM that staging was checked; only then do stories move to Done.
- Reports bugs. Sofia files each bug against the scenario it breaks, and the fix goes
  through `bc-enhancement`.

### Pipeline owner

- Owns this repo: the installer, `/pipeline`, the tools and Sofia's Tintash rules.
- Chooses the BMad and hGATE versions and publishes releases ([Updating](updating.md)).
- Helps teams with problems ([Troubleshooting](troubleshooting.md)).
- Does not approve project gates unless they are also the project's tech lead.

## Who acts at each stage

| Stage | Acts | Approves |
|---|---|---|
| 0 Setup | Anyone | Whoever runs it first names the PM and tech lead; you confirm BMad's settings; PM names the initiative |
| 1 Notes | PM | PM checks the note |
| 2 PRD draft | PM with John | – |
| 3 PRD approval | PM, tech lead | Client |
| 4 Areas | Tech lead | GATE-DISC-BOUNDARY |
| 5 Scenarios, spec review | PM, tech lead | PM (rules), GATE-REF-APPROVAL, GATE-SREV-REPORT |
| 6 Tickets | PM with Sofia | PM |
| 7–8 Build | Developer | Tech lead: plan, GATE-IMPL-SIGNOFF |
| 9 Verify | Separate reviewer | GATE-VER-REPORT |
| 10 Iterate | Developer | Tech lead: plan, GATE-IMPL-SIGNOFF |
| 11 Journey | Tech lead | Tech lead confirms |
| 12 Done | QA, PM | QA confirms staging; PM closes |
