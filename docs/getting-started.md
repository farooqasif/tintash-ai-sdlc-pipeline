# Getting started

This guide sets up a Mac from nothing, adds the pipeline to a practice project, and walks
through a first run on the Brightdesk sample notes. Allow about an hour for the setup and
the first few stages.

## Terminal or Claude Code?

You type commands in two places. This guide always says which.

| Where | How you get there | Example commands |
|---|---|---|
| **Terminal** | Open the Terminal app (Cmd+Space, type "Terminal") | `brew ...`, `git ...`, `bash ...`, `claude`, `npm run pipeline` |
| **Claude Code** | Type `claude` in Terminal, in the project folder | `/pipeline`, `/bc-review room-bookings full`, or plain English |

Anything starting with `/` goes inside Claude Code. To leave Claude Code and get back to
Terminal, type `/exit`.

## 1. Install the tools (once per Mac)

### Homebrew

Check if you have it. In Terminal:

```bash
brew --version
```

If you see `command not found`, install it with the command on [brew.sh](https://brew.sh):

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

When it finishes it prints **Next steps** with two or three commands. Copy and run them,
then close Terminal and open it again.

### Node, uv, Git and Claude Code

In Terminal:

```bash
brew install node uv git gh
brew install --cask claude-code
```

Check them:

```bash
node -v
uv --version
git --version
gh --version
claude --version
```

**Success looks like:** five version numbers. `node -v` must show `v22` or higher. If it
shows less, run `brew upgrade node`.

### Tell Git who you are (first time only)

```bash
git config --global user.name "Your Name"
git config --global user.email "you@tintash.com"
```

### Sign in to GitHub

The pipeline checks who signs each gate through your GitHub account. In Terminal:

```bash
gh auth login
gh auth refresh -h github.com -s user:email
```

Choose **GitHub.com** and sign in with the browser. The second command lets the pipeline
match your work email to your account.

### Sign in to Claude Code

```bash
claude
```

Follow the steps to sign in with **your own** Claude account. Then type `/exit`.

## 2. Get the pipeline repo (once per Mac)

In Terminal. Replace `<repo-url>` with this repo's clone address (on its web page, the
**Code** button):

```bash
git clone <repo-url> ~/tintash-delivery-pipeline
```

**Success looks like:** `ls ~/tintash-delivery-pipeline` shows `install.sh`, `VERSION`,
`pipeline`, `docs` and `examples`.

## 3. Make a practice project

In Terminal:

```bash
mkdir -p ~/projects/brightdesk-demo
bash ~/tintash-delivery-pipeline/install.sh ~/projects/brightdesk-demo
```

It takes a few minutes. It prints seven steps, `1/7 BMad 7.2.1 (skills 2047f07)` to `7/7 CLAUDE.md`.

**Success looks like:**

```text
Done. Next:
  git add -A && git commit -m "chore: install Tintash pipeline 1.1.0"
  claude        then type  /pipeline
```

If it says `ERROR:` instead, see [Troubleshooting](troubleshooting.md).

Now add the sample notes and commit everything. In Terminal:

```bash
cd ~/projects/brightdesk-demo
mkdir -p samples
cp ~/tintash-delivery-pipeline/examples/brightdesk/*.md samples/
git add -A && git commit -m "chore: install Tintash pipeline 1.1.0 and add sample notes"
```

Check the stage from Terminal:

```bash
npm run pipeline
```

**Success looks like:**

```text
Stage 0: Setup
Next: Name the PM and the tech lead (name and email each; they may be the same person)
Gate: Whoever runs this first names them; both are checked through GitHub at every gate
Who: You
```

## 4. First run on the Brightdesk notes

Brightdesk is a fictional coworking space. The PM had a call
([call notes](../examples/brightdesk/2026-12-14-brightdesk-call.md)) and got a follow-up
[email](../examples/brightdesk/2026-12-15-brightdesk-email.md) that changes one rule.

In Terminal, in the project folder:

```bash
claude
```

Inside Claude Code:

```text
/pipeline
```

`/pipeline` reports the stage, says the next step and who acts, and asks
"Start ... now?". Answer **yes** to go on. After each step it shows the changed files and
commits them, then reports the next stage. What to expect:

| Stage | What you do | What to check |
|---|---|---|
| 0 Setup | Name yourself as both PM and tech lead, with the email of your GitHub account. Accept BMad's settings. When asked for an initiative name, type `room-booking`. | `_bmad/custom/config.toml` has `active_initiative = "initiative-room-booking"` |
| 1 Clean the notes | Say the notes are in `samples/` | A note appears in `_bmad-output/notes/`. It must say bookings are up to **3 hours** (the email corrected the call's 2 hours), and list recurring slots as an open question. |
| 2 Draft the PRD | Answer John's questions. For practice, say recurring slots are out of scope. | A PRD in `_bmad-output/initiative-room-booking/` |
| 3 Approve the PRD | Play the client: say "Lina (Brightdesk) approved v1.0 today" | PRD frontmatter has `status: final` and an `approved:` line |
| 4 Find the areas | Read the proposed areas, approve as tech lead | `docs/domain-map.md`; expect two areas, such as `room-bookings` and `notifications` |
| 5 Scenarios and spec review | Confirm the business rules; approve the spec; approve the review | `.github/skills/room-bookings/bdd-scenarios.md` and a report in `docs/verification/bc-reviews/` |
| 6 Tickets | Say yes to writing stories; choose **keep local** | Story files under `_bmad-output/initiative-room-booking/tickets/` |
| 7–8 Build | Approve the plan; review the tests; sign off | Tests in `test/`, code in `src/`, a record in `docs/verification/bdd-signoffs/` |
| 9 Verify | Approve the full review report | The area is `VERIFIED` |

Stages 5 to 9 then repeat for the second area. When both are `VERIFIED`, stage 11 checks
the journey "book a room and get the email". In our own test run this check found that
nothing connected the two areas at runtime, so stage 10 fixed it. That is the point of the
journey check: `VERIFIED` means an area matches its spec, not that the areas are wired
together.

You can stop at any time with `/exit`. Everything is saved in files and commits. Next time,
run `claude` in the project folder and type `/pipeline` again; it picks up where you were.

## 5. A second practice run (optional)

The [Kestrel Home notes](../examples/kestrel-home/) (partial refunds for an online shop)
have more to catch: the email changes the refund window from 30 to 45 days, refunds over
200 dollars need a supervisor, and the shipping-cost question is still open. Make a new
project the same way (`~/projects/kestrel-demo`) and see whether the PRD catches all of it.

## 6. A real project

- **New project:** make an empty folder, run the installer on it, commit, `claude`,
  `/pipeline`. Put the client's call notes in the project (for example `notes/`) and
  commit them before stage 1.
- **Existing project:** commit or stash your work first, then run the installer on the
  project's root folder. If the project has no test runner, the installer adds TypeScript
  and Jest. hGATE's checks only support TypeScript and Jest.
- **Already set up by a teammate:** don't install. Clone the project, run `npm install`,
  then `claude` and `/pipeline`. See [Working as a team](working-as-a-team.md).

Next: [Stages](stages.md) explains each stage, and [Roles and gates](roles-and-gates.md)
explains who approves what.
