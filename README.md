# Tintash delivery pipeline

One way to deliver every client project at Tintash: from call notes to verified,
tested code and tickets, run in Claude Code inside the project's Git repo.

- **BMad Method** turns call notes into a cleaned note, then a PRD that John (BMad's
  product manager agent) drafts and validates with you, then the client approves.
- **hGATE** takes the approved PRD and splits it into areas (bounded contexts). For one
  area at a time it writes BDD scenarios, reviews them, builds the code test-first, and
  reviews the result. People approve each step. hGATE's own review process is used as is.
- **Sofia** (BMad's product owner agent) copies hGATE's scenarios, word for word, into
  an epic and stories, and publishes them to Jira or Linear if you want.
- **`/pipeline`** runs the whole flow in one Claude Code session. It reads the project's
  files, tells you the stage and the next step, asks before starting it, stops at every
  approval, and commits after each step.
- **Named signers.** Each project names a PM and a tech lead. They sign gates from their own
  machines, checked through their GitHub account; anyone else is blocked from signing.

```text
call notes ─▶ BMad: note ─▶ PRD ─▶ client approval
                                     │
                                     ▼
            hGATE: areas ─▶ scenarios ─▶ spec review ─▶ build test-first ─▶ full review
                                │                                              │
                                ▼                                              ▼
                     Sofia: epic + stories (Jira / Linear / local)    journey check ─▶ QA ─▶ done
```

**Who it's for:** Tintash PMs, tech leads, developers and QA. You don't need to know
BMad or hGATE to start: `/pipeline` tells you what comes next and who must approve it.

## Quick start (Mac)

There are two places you type commands:

- **Terminal** (the Mac app). Commands like `brew`, `git`, `bash`, `claude`.
- **Inside Claude Code** (after you type `claude` in Terminal). Commands that start with
  `/`, like `/pipeline`. If you type `/pipeline` in Terminal you get
  `zsh: no such file or directory`.

**1. Install the tools (once per Mac).** In Terminal:

```bash
brew install node uv git gh
brew install --cask claude-code
gh auth login
gh auth refresh -h github.com -s user:email
```

`gh` signs you in to GitHub. The pipeline uses it to check who approves each gate, so the
PM and tech lead need it, even when the project's code is on Bitbucket. The last command
lets the pipeline match your work email to your GitHub account. You need Node 22 or higher (`node -v` shows it). Don't have Homebrew? See
[Getting started](docs/getting-started.md).

**2. Get this repo (once per Mac).** In Terminal, replace `<repo-url>` with this repo's
clone address (the green **Code** button on its page):

```bash
git clone <repo-url> ~/tintash-delivery-pipeline
```

**3. Add the pipeline to a project (once per project, by one person).** In Terminal. Use
your project's folder in place of `~/projects/my-project`. A new, empty folder is fine.

```bash
mkdir -p ~/projects/my-project
bash ~/tintash-delivery-pipeline/install.sh ~/projects/my-project
```

For an existing project, commit your work first: the installer stops if the project has
unsaved changes.

**4. Commit what it added.** In Terminal:

```bash
cd ~/projects/my-project
git add -A && git commit -m "chore: install Tintash pipeline 1.1.0"
```

**5. Start.** In Terminal type `claude`, sign in with your own Claude account the first
time, then inside Claude Code type:

```text
/pipeline
```

On the first run, `/pipeline` asks for the PM's and the tech lead's name and email (they may
be the same person). See [Who signs the gates](#who-signs-the-gates).

Teammates do **not** run the installer again. They clone the project, run `gh auth login`
once, and run `claude`.
See [Working as a team](docs/working-as-a-team.md).

## What gets added to a project

| Path | What it is | Who changes it |
|---|---|---|
| `.claude/skills/bmad*`, `.claude/skills/bmod-*` | BMad Method skills (John, Sofia and others) | BMad installer |
| `.github/skills/<hgate skill>/` | hGATE skills: `domain-exploration`, `bc-refinement`, `bc-review`, `bc-implementation`, `bc-enhancement`, `cross-bc-validation`, `hgate-guide`, `architecture-decision-exploration` | hGATE |
| `.claude/skills/<hgate skill>` | Links so Claude Code finds the hGATE skills | Installer |
| `.claude/skills/pipeline/SKILL.md` | The `/pipeline` mediator | This repo (updated on re-install) |
| `tools/pipeline/state.mjs` | Works out the stage (`npm run pipeline`) | This repo (updated on re-install) |
| `tools/pipeline/team.mjs` | Names the PM and tech lead and checks who may sign (`npm run team`) | This repo (updated on re-install) |
| `tools/ticket-check/check.mjs` | Checks stories copy the scenarios (`npm run verify:tickets`) | This repo (updated on re-install) |
| `tools/bdd-traceability`, `tools/verify-spec`, `tools/shared`, `tools/project-projection`, `tools/project-status`, `tools/gherkin-viewer`, `tools/business-verification` | hGATE's checks and viewer | hGATE |
| `docs/change-classification.md`, `docs/hgate-project.schema.json` | hGATE reference files | hGATE |
| `_bmad/custom/bmad-agent-po.toml`, `_bmad/custom/tintash-ticket-template.md` | Sofia's Tintash rules | Your team (kept on re-install) |
| `CLAUDE.md` | hGATE's project instructions plus the Tintash pipeline section | Tintash section updated on re-install |
| `.github/workflows/hgate-verify.yml` | GitHub Actions check: hGATE checks, tests, `verify:tickets` | Installer (only if missing) |
| `package.json` | npm scripts: `pipeline`, `verify:spec`, `verify:bdd`, `verify:tickets`, `verify:properties`, `project:sync`, `project:check`, `project:status` (and `test` if there was none) | Installer |
| `jest.config.js`, `tsconfig.json`, `src/`, `test/` | TypeScript and Jest, only if the project had no test runner | Installer |
| `.gitignore` | Adds `node_modules/`, `.hgate/`, `.DS_Store`, `_bmad/custom/*.user.toml` | Installer |
| `.tintash-pipeline` | Which pipeline, BMad and hGATE versions were installed | Installer |
| `.tintash-team.json` | The PM, the tech lead and the history of changes (made on the first `/pipeline` run) | `/pipeline` (`team.mjs`) |

As you work, the pipeline adds `_bmad/` settings, `_bmad-output/` (notes, PRD, tickets),
`docs/domain-map.md`, `docs/context-map.md`, `docs/verification/` (reviews and
sign-offs), one `.github/skills/<area>/` folder per area, and code in `src/` and `test/`.

## The stages

`/pipeline` names one of these stages every time it runs. Details: [Stages](docs/stages.md).

| Stage | What happens | Tool | Who approves |
|---|---|---|---|
| 0 Setup | Name the PM and tech lead; BMad settings; name the initiative folder | `/pipeline`, `/bmad` | Whoever runs it first names the team; you confirm settings; PM names the initiative |
| 1 Clean the notes | Call notes become one cited note | BMad (`/bmad-distill`) | PM checks the note |
| 2 Draft the PRD | John drafts the PRD with the PM | `/bmad-agent-pm` | PM answers John's questions |
| 3 Validate and approve the PRD | Open questions settled; client approves a version | `/bmad-agent-pm` | PM and tech lead review; **client approves** |
| 4 Find the areas | Bounded contexts and how they connect | `/domain-exploration` | Tech lead (GATE-DISC-BOUNDARY) |
| 5 Write the scenarios, spec review | BDD scenarios for the next area; independent review | `/bc-refinement`, `/bc-review <area> spec-only` | PM confirms rules; tech lead approves spec (GATE-REF-APPROVAL) and review (GATE-SREV-REPORT) |
| 6 Publish tickets | One epic per area, one story per Feature | `/bmad-agent-po` (Sofia) | PM: write them? upload where? |
| 7 Build test-first | Plan, failing tests, code | `/bc-implementation` | Tech lead approves the plan |
| 8 Build and sign off | All scenarios have passing tests; BDD sign-off | `/bc-implementation` | Tech lead (GATE-IMPL-SIGNOFF) |
| 9 Verify | Independent full review of code against spec | `/bc-review <area> full` | Tech lead (GATE-VER-REPORT) |
| 10 Iterate | Changes, bugs, review or journey findings | `/bc-enhancement` | Tech lead approves plan and sign-off |
| 11 Validate the journey | Checks areas work together end to end | `/cross-bc-validation` | Tech lead confirms the journey |
| 12 Done | QA checks staging; stories closed | `/bmad-agent-po` | QA, then PM |

Stages 5 to 10 repeat for each area, one area at a time.

## Who signs the gates

Each project names one **PM** and one **tech lead**. Only they can approve gates, each on
their own machine, and the pipeline checks who you are through the GitHub account signed in
with `gh`. A name typed in the chat isn't enough. Details:
[Roles and gates](docs/roles-and-gates.md#who-may-sign).

- **First run.** Whoever runs `/pipeline` first gives the PM's and the tech lead's name and
  email. The PM and tech lead may be the same person. They're saved in `.tintash-team.json`,
  which is committed. Projects made with 1.0.0 are asked once, on their next run.
- **Signing a gate.** `npm run pipeline` shows a `Signs:` line naming who the next gate
  needs. If that's not you (for example, a developer running the build), you can still do
  the work up to the gate, but signing is blocked. Commit and push. The named person then
  pulls, runs `/pipeline` on their own machine and signs.
- **Changing the PM or tech lead.** The current PM or tech lead asks `/pipeline`, or runs
  `npm run team -- set --role <pm|tech-lead> --name "<name>" --email <email>` in Terminal.
  Each change is kept in the file's history. Gates already signed stay valid; gates not yet
  signed now wait on the new person.
- **Checking who you are.** `npm run team -- whoami` shows the GitHub account you're signed in
  as and your roles here. `npm run team` shows the team and its history.
- **Repo on Bitbucket or another host.** It still works: your identity is checked through
  GitHub, but your write access to the repo isn't. That host checks it when you push the
  sign-off. On GitHub, the pipeline also checks you have write access.
- **Blocked when it should be you?** Check `npm run team -- whoami`. If GitHub keeps your
  email private, run `gh auth refresh -h github.com -s user:email`. More in
  [Troubleshooting](docs/troubleshooting.md).

This is a guide, not a lock: someone could edit the team file by hand. To enforce approvals,
use GitHub branch protection with `CODEOWNERS`, or Bitbucket branch permissions.

## Documentation

- [Getting started](docs/getting-started.md): first-time setup and a first run on sample notes
- [Stages](docs/stages.md): each stage in detail, and how to run it by hand
- [Roles and gates](docs/roles-and-gates.md): who does and approves what
- [Tickets](docs/tickets.md): Sofia's rules, Jira and Linear
- [Working as a team](docs/working-as-a-team.md): shared repos, CI, checking status
- [Updating](docs/updating.md): new versions, and the release checklist
- [Troubleshooting](docs/troubleshooting.md): errors seen in practice
- [Examples](examples/): sample client notes (Brightdesk, Kestrel Home)
- [Changelog](CHANGELOG.md)

## Versions

| Part | Version |
|---|---|
| This pipeline | 1.1.0 (see `VERSION`) |
| BMad Method | npm `bmad-method` 7.2.1, skills from BMAD-METHOD commit `2047f07` |
| hGATE | [mali-tintash/hgate](https://github.com/mali-tintash/hgate) at commit `befc033` |
| Node | 22 or higher |
| GitHub CLI (`gh`) | Any recent version, signed in, for the PM and tech lead |
| Tests | TypeScript and Jest (hGATE's checks support only these) |

Each project records what it got in its `.tintash-pipeline` file.

## Updating

Pull this repo, then run the installer on the project again and commit:

```bash
git -C ~/tintash-delivery-pipeline pull
bash ~/tintash-delivery-pipeline/install.sh ~/projects/my-project
```

It updates `/pipeline`, its tools and the Tintash section of `CLAUDE.md`, and keeps
everything else. See [Updating](docs/updating.md).

## Support

Pipeline owner: Farooq Asif (farooq@tintash.com).
Report problems with the exact command you ran and the full message you saw.
