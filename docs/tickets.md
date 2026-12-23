# Tickets

Sofia is BMad's product owner agent (`/bmad-agent-po`). In this pipeline she does one job:
she copies hGATE's approved scenarios into tickets. She never writes requirements of her
own. The scenarios in `.github/skills/<area>/bdd-scenarios.md` are the only source of
behaviour; tickets are copies of them.

## Tintash rules for Sofia

These rules are in `_bmad/custom/bmad-agent-po.toml`, with the story layout in
`_bmad/custom/tintash-ticket-template.md`. Both are team files: commit them.

- **One epic per area.** One story per `Feature` block in `bdd-scenarios.md`. Stories are
  not merged, split or added, even when the usual slicing rules suggest it.
- **Scenarios copied word for word**, each with its `@scenario` tag, in a `gherkin` block,
  under **Requirements**. Never reworded, never turned into another format, never dropped.
  If a scenario looks wrong, the fix is in hGATE (`/bc-refinement` or `/bc-enhancement`),
  not in the ticket.
- **Only approved areas.** An area is published only once its `status.md` says `REFINED`,
  `SPEC_REVIEWED` or later.
- **Changes update in place.** When scenarios change, the existing stories are updated and
  keep their IDs. A Done story whose scenarios changed is reopened.
- **Bugs name a scenario.** A bug ticket names the `@scenario` it breaks. If no scenario
  covers it, the fix starts with `/bc-enhancement`.
- **Done means done.** A story is Done only when the tech lead's sign-off covers all its
  scenarios and QA has checked staging.
- **No building with BMad.** Code is built with `bc-implementation` or `bc-enhancement`,
  never `bmad-build` or `bmad-agent-dev`.

## The flow

1. **Write.** When an area's spec is approved (stage 6), `/pipeline` asks
   "Write the stories for <area> now?". On yes, Sofia writes the epic and stories as local
   files under `_bmad-output/initiative-<name>/tickets/epic-<area>/`, and
   `npm run verify:tickets -- <area>` runs until it passes.
2. **The upload question.** Claude then asks:
   **"Upload these to Jira, to Linear, or keep them local?"** It asks even when only one
   tracker is set up.
   - **Jira or Linear:** Sofia publishes, then adds
     `Decision: <date> tracker is <Jira|Linear> (<project or team key>)` to the epic's Notes.
     Every later change for that area uses the same tracker. A published area never moves
     to the other tracker.
   - **Keep local:** the epic's Notes get `Decision: <date> tracker is none (kept local)`
     and `/pipeline` stops asking. You can still build.
3. **Status moves.** Each needs the PM's yes:

   | When | Stories move to |
   |---|---|
   | Build starts (stage 7) | In Progress |
   | The tech lead signs off the tests (`IMPLEMENTED`, before the full review) | In Review |
   | The area is `VERIFIED` **and** QA has checked staging | Done |

   If QA hasn't checked staging yet, stories stay In Review.

## Checking the copies: `verify:tickets`

In Terminal, in the project folder:

```bash
npm run verify:tickets                    # every area
npm run verify:tickets -- room-bookings   # one area
npm run verify:tickets -- room-bookings --published
```

It reads the local story files (not Jira or Linear) and fails when:

- a scenario's wording differs from `bdd-scenarios.md`,
- a scenario is in no story, or in two stories,
- a story mixes scenarios from two Features,
- a story has a scenario that no longer exists.

`--published` also fails if any of the area's stories has not been sent to the tracker
yet (no `tracker_id`). `/pipeline` runs it before a build or behavioural change starts.
If the PM chose to build without published tickets, that decision is recorded in the
area's `decisions.md`.

The CI check (`.github/workflows/hgate-verify.yml`) runs `verify:tickets` on every pull
request.

Before any scenario exists it prints `Nothing to check yet: no scenarios found.`

## Connecting Jira

Each person signs in on their own machine. No credentials go in the repo.

1. Install Atlassian's command line tool, `acli`. In Terminal:

   ```bash
   brew tap atlassian/homebrew-acli && brew install acli
   ```

2. Sign in. In Terminal, replace `<site>` with your Jira site (for example
   `tintash.atlassian.net`):

   ```bash
   acli jira auth login --web --site <site>
   ```

   A browser window opens; approve it there.
3. The first time anyone on the project picks **Jira**, Sofia runs her store setup and asks
   for the site and project key. The settings are saved in
   `_bmad/custom/trackers/jira.toml` (commit it; it holds no password).

**"In Review" status.** Jira's default workflow has To Do, In Progress and Done, but not In
Review. Sofia checks this at the first publish and tells you what to add:

- *Team-managed project:* a project admin adds an **In Review** column under Project
  settings, Board.
- *Company-managed project:* a Jira admin adds the status to the workflow.
- Or, if you can't add one, set `review` to the In Progress status in the project's store
  settings, and say so to the team.

## Connecting Linear

1. Add Linear's MCP server to Claude Code. In Terminal, in the project folder:

   ```bash
   claude mcp add --transport http linear-server https://mcp.linear.app/mcp
   ```

2. Start `claude`, type `/mcp`, choose `linear-server` and sign in in the browser.
3. The first time anyone picks **Linear**, Sofia asks for the team key. Settings go in
   `_bmad/custom/trackers/linear.toml` (commit it).

Linear also needs an **In Review** state (in the Started group): add it under Settings,
Teams, Issue statuses, or map review to In Progress.

## How the two trackers' settings are used

Each tracker's settings live in `_bmad/custom/trackers/<jira|linear>.toml`. Before
publishing, Claude copies the chosen one to `_bmad/custom/ticketing-store-config.toml`,
which is the file Sofia reads. Commit all three.

## Changing the rules

Sofia's Tintash rules are team files. A project can change them, but every project should
start from the same rules. Suggest changes to the pipeline owner. When you re-run the
installer on a project whose copy differs, it keeps yours and prints a note, so you can
compare.
