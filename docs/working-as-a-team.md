# Working as a team

The pipeline lives in the project's own repo. Once one person has installed it and
committed, everyone else just clones the project and starts Claude Code. hGATE's review
process is used exactly as it is: its gates, its reviews and its sign-off records.

## Joining a project that already has the pipeline

Do **not** run `install.sh` again. In Terminal:

```bash
git clone <project-repo-url> ~/projects/<project-name>
cd ~/projects/<project-name>
npm install
gh auth login
claude
```

Then inside Claude Code:

```text
/pipeline
```

`<project-repo-url>` is the client project's clone address, and `<project-name>` is any
folder name you like. You need the same tools as everyone else (see
[Getting started](getting-started.md), step 1).

## Shared and personal settings

| Shared (committed) | Personal (never committed) |
|---|---|
| `.claude/skills/` (BMad, hGATE links, `/pipeline`) | Your Claude account (you sign in when you first run `claude`) |
| `.github/skills/` (hGATE skills and every area's spec and `status.md`) | `_bmad/custom/config.user.toml` (your BMad preferences; git-ignored) |
| `_bmad/` including `_bmad/custom/config.toml` (with `active_initiative`) | Jira sign-in (`acli jira auth login`) |
| `_bmad/custom/bmad-agent-po.toml`, `tintash-ticket-template.md`, `trackers/*.toml` | Linear sign-in (`claude mcp add ...` and `/mcp`) |
| `_bmad-output/` (notes, PRD, tickets) | `node_modules/`, `.hgate/` (rebuilt on each machine) |
| `.tintash-team.json` (PM, tech lead and the change history) | Your GitHub sign-in (`gh auth login`) |
| `CLAUDE.md`, `tools/`, `docs/`, `package.json`, `package-lock.json` | |

Never put passwords, API tokens or personal settings in a committed file.

## Rules for working together

- **One area at a time.** Refine an area only when it's next to be built. `verify:bdd`
  checks the whole repo, so an area with scenarios but no tests blocks every other area's
  sign-off. `/pipeline` enforces this and warns if two areas are in progress.
- **Commit after every step.** `/pipeline` does this for you. hGATE stops when it finds
  uncommitted changes, and the next person's `/pipeline` reads the committed files.
- **Pull before you start.** In Terminal: `git pull`. Then `/pipeline` reports where the
  project really is, including your teammates' work.
- **Merge with merge commits.** BDD sign-off records name an exact commit. Squash or rebase
  merges create new commits, so the record no longer points at what was signed. On GitHub
  or Bitbucket, choose "Create a merge commit" (or "Merge commit") for pull requests.
- **Only the named PM and tech lead sign**, each from their own machine, checked through
  their GitHub account. If a gate waits on someone else, `/pipeline` blocks signing and says
  who it waits on: commit and push, and they pull and run `/pipeline` to sign. See
  [Roles and gates](roles-and-gates.md#who-may-sign).
- **Don't edit signed records.** Sign-off records and review reports in
  `docs/verification/` are never changed. A new attempt makes a new file.

## Continuous checks (CI)

### GitHub

The installer adds `.github/workflows/hgate-verify.yml`, based on hGATE's template. On
every pull request and every push to `main` it runs: `project:check`, `verify:spec`,
`verify:bdd`, the optional property check, `npm test` and `verify:tickets`. Commit it with
the rest. hGATE recommends making this check required for merging.

It uses plain `verify:spec`, not hGATE's `verify:spec -- --phase implementation`, because
that version fails as soon as any area is built.

Expect it to fail with `BDD008 ... no BDD scenario specification files were discovered`
until the first area has scenarios, and while an area has scenarios but no tests yet. Keep
an area's scenarios and build on one branch and merge it when it is signed off.

### Bitbucket

Signing works on Bitbucket too: the PM and tech lead are still checked through their GitHub
account (`gh auth login`), but their write access to the Bitbucket repo isn't checked by the
pipeline. Bitbucket checks it when they push the sign-off.

hGATE ships a Bitbucket template:
[`templates/ci/bitbucket-pipelines.hgate.yml`](https://github.com/mali-tintash/hgate/blob/befc0330301ecc853d050235d06fe26102df7d6c/templates/ci/bitbucket-pipelines.hgate.yml).

1. Copy it into the project as `bitbucket-pipelines.yml` (or merge it into the one you
   have).
2. Replace `verify:spec -- --phase implementation` with `verify:spec`.
3. Optionally add a line `- npm run --silent verify:tickets` after `- npm test`, to match
   the GitHub check.
4. Commit it.

## Checking status

**From Terminal**, in the project folder:

```bash
npm run pipeline
```

It prints the stage, each area's lifecycle and tickets, any journey findings, and the next
step with who acts. It only reads files; it changes nothing.

**In the hGATE viewer** (a page in your browser). In Terminal:

```bash
npm run project:sync
npm run project:status
open tools/gherkin-viewer/index.html
```

Click **Load project** and pick the project folder. The **Board** tab shows each area's
lifecycle and gates, **Project** shows how areas connect, and **Scenarios** shows the BDD
scenarios. Nothing is uploaded. If `project:sync` changed `docs/hgate-project.json`, commit
it.

**In Jira or Linear**, if the area's tickets were published: one epic per area, with its
stories in To Do, In Progress, In Review or Done (see [Tickets](tickets.md)).
