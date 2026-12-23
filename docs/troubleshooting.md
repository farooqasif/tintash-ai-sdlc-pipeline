# Troubleshooting

Errors people have hit, what they mean, and the fix. If yours isn't here, send the
pipeline owner the exact command and the full message.

## In Terminal

### `zsh: no such file or directory: /bmad` (or `/pipeline`, `/bc-review` ...)

You typed a Claude Code command in Terminal. Commands starting with `/` go **inside**
Claude Code. In Terminal, go to the project folder and start Claude Code first:

```bash
cd ~/projects/my-project
claude
```

Then type `/pipeline` there.

### `/path/to/...: Read-only file system` (or `No such file or directory: /path/to/...`)

You copied a command with an example path in it. Replace the example with your real
folder. For example, not `/path/to/your-project` but `~/projects/my-project`.

### `zsh: no matches found` or `No such file or directory` for a project file

You are probably not in the project folder. Check where you are and go there:

```bash
pwd
cd ~/projects/my-project
ls
```

`ls` should list `package.json`, `CLAUDE.md` and `.github` (use `ls -a` to see the hidden
folders). Some commands with `*` or `?` fail in zsh when nothing matches; being in the
right folder usually fixes it.

### `ERROR: Save your current changes first`

The installer only runs on a project with no unsaved changes, so you can see exactly what
it added. Commit first:

```bash
cd ~/projects/my-project
git add -A && git commit -m "save work"
```

Then run the installer again.

### `ERROR: Node 22 or higher is needed`

```bash
brew upgrade node
node -v
```

If `node -v` still shows the old version, another Node is first on your path (often from
`nvm`). Run `nvm install 22 && nvm use 22`, or remove the old one.

### `ERROR: ... is not installed. On a Mac run: brew install node uv git`

Run the command it shows, close Terminal, open it again, and retry.

### `ERROR: That is your home folder` / `Use the root folder of the Git project`

Give the installer the project folder itself, for example
`bash ~/tintash-delivery-pipeline/install.sh ~/projects/my-project`, not `~` and not a
subfolder of the project.

### `ERROR: Run this for a project folder, not inside the pipeline repo itself`

You ran it on `~/tintash-delivery-pipeline`. Give your project's folder instead.

### `claude: command not found`

Claude Code isn't installed, or Terminal hasn't picked it up yet:

```bash
brew install --cask claude-code
```

Close Terminal, open it again, and run `claude --version`.

### `Please tell me who you are` when committing

Git needs your name once:

```bash
git config --global user.name "Your Name"
git config --global user.email "you@tintash.com"
```

## Inside Claude Code

### `/pipeline` (or another skill) doesn't show up

Claude Code loads skills when it starts. Type `/exit`, then run `claude` again in the
project folder. Check that you started it in the project's root folder (the one with
`.claude/`), and that the installer's files are committed or at least present
(`ls .claude/skills`).

### `bmad-ingest` not found at stage 1

Newer BMad downloads name the note skill `bmad-distill`. Tell Claude to use `bmad-distill`
on the notes (or type `/bmad-distill` yourself). Notes still go to `_bmad-output/notes/`.

### `Signing blocked: this gate waits on ...`

The gate needs the PM or tech lead named in `.tintash-team.json`, and the GitHub account
signed in on this machine is not theirs. This is expected when a developer runs the build:
commit and push, and the named person pulls, runs `/pipeline` and signs. If you *are* that
person:

- `npm run team -- whoami` shows which GitHub account you're signed in as. Switch with
  `gh auth login`.
- If it says GitHub would not share your email: `gh auth refresh -h github.com -s user:email`.
- If the email in the team file is wrong, the PM or tech lead fixes it with
  `npm run team -- set --role <pm|tech-lead> --name "<name>" --email <email>`.
- `has read access`: ask the repo's owner for write access on GitHub.

### `WARNING: this project has no remote yet`

You can sign, but your write access wasn't checked. Push the project to GitHub
(`git remote add origin <url>` and `git push -u origin main`) before the tech lead signs.

### `The GitHub CLI (gh) is not installed` / `You are not signed in to GitHub here`

In Terminal: `brew install gh`, then `gh auth login`. You can still see the status without
it, but you can't sign gates.

### hGATE stops: uncommitted changes

hGATE refuses to start a stage while there are uncommitted changes, so it can tell your
manual edits from its own. Commit, then continue. In Terminal:

```bash
git add -A && git commit -m "<what you changed>"
```

If you changed behaviour by hand, hGATE asks what you meant and may send the change
through `bc-enhancement`.

### `verify:bdd` fails before any scenarios exist

```text
BDD008 .:1 no BDD scenario specification files were discovered
```

Expected until the first area has scenarios (stage 5). The same check fails while an area
has scenarios but no tests yet; that is why only one area is refined at a time. In CI,
this means a branch is red until its area is built and signed off.

### `verify-spec` fails with VSP105 (no Sequelize Models section)

hGATE's build check wants a "Sequelize Models" section in the area's `domain-model.md`. If
the project doesn't use Sequelize, add the section and say "Not used". Ask Claude to do it
through `bc-refinement`, then commit.

### Sofia reworded the scenarios

Tickets must copy scenarios word for word. In Terminal:

```bash
npm run verify:tickets -- <area>
```

Each `FAIL ... wording differs in <file>` line names a story to fix. Ask Sofia to copy the
scenarios exactly from `.github/skills/<area>/bdd-scenarios.md`, and run the check again
until it says `OK`. If the scenario itself is wrong, fix it with `/bc-enhancement`, not in
the ticket.

### Jira has no "In Review" status

Jira's default workflow has no In Review. A project admin adds it (team-managed: Project
settings, Board; company-managed: a Jira admin edits the workflow). If you can't, map
review to In Progress in the store settings. See [Tickets](tickets.md#connecting-jira).

### The full review fails on a requirement

A PRD requirement has no scenario. `/pipeline` sends the area to stage 10
(`bc-enhancement`) to add it. To avoid it, check during stage 5 that every core rule has at
least one scenario.

### Two areas are in progress

`npm run pipeline` prints `WARNING: More than one area is in progress`. Finish the build and
sign-off of one before refining another. Sign-offs wait until every refined area has tests.

### The session got very long

Everything is in files. Type `/compact`, then `/pipeline`; it reads the state again.
