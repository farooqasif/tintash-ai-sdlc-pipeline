# Updating

## Update a project to the latest pipeline

One person does this, then commits; teammates just `git pull`.

In Terminal. Use your project's folder in place of `~/projects/my-project`:

```bash
git -C ~/tintash-delivery-pipeline pull
cd ~/projects/my-project
git status
```

`git status` must say `nothing to commit, working tree clean`. If not, commit first. Then:

```bash
bash ~/tintash-delivery-pipeline/install.sh ~/projects/my-project
git add -A && git commit -m "chore: update Tintash pipeline to $(cat ~/tintash-delivery-pipeline/VERSION)"
```

Then restart Claude Code (`/exit`, then `claude`) so it loads the new `/pipeline`.

### What a re-run changes and keeps

| Replaced with this repo's version | Kept as it is |
|---|---|
| `/pipeline` skill: `.claude/skills/pipeline/SKILL.md` | BMad (skipped if `.claude/skills/bmad` exists) |
| `tools/pipeline/state.mjs`, `tools/pipeline/team.mjs` | hGATE skills, tools and docs that already exist |
| `tools/ticket-check/check.mjs` | hGATE's section of `CLAUDE.md`, and the rest of your `CLAUDE.md` |
| The "Tintash pipeline" sections of `CLAUDE.md` | Sofia's rules: `_bmad/custom/bmad-agent-po.toml`, `_bmad/custom/tintash-ticket-template.md` |
| The pipeline's npm scripts in `package.json` | `.github/workflows/hgate-verify.yml` |
| `.tintash-pipeline` | Your areas, specs, tests, code, PRD, notes and tickets |
| | `.tintash-team.json` (your PM, tech lead and history) |

If your copy of Sofia's rules differs from this version, the installer keeps yours and
prints a line like:

```text
_bmad/custom/bmad-agent-po.toml differs from this version; kept yours (compare with .../pipeline/bmad-custom/bmad-agent-po.toml)
```

Compare the two files and copy over what you want. Re-running when nothing changed leaves
the project unchanged.

## Change the BMad or hGATE version

The installer reads three settings from the environment:

| Setting | Default | Meaning |
|---|---|---|
| `BMAD_VERSION` | `7.2.1` | npm version of the `bmad-method` installer |
| `BMAD_REF` | `2047f07bc848a1f92fa28790237092cf3d260427` | BMad commit the skills come from. The installer downloads skills from GitHub, so the npm version alone does not fix which skills you get |
| `HGATE_REF` | `befc0330301ecc853d050235d06fe26102df7d6c` | hGATE commit (or tag) to install |

There is also `HGATE_REPO` (default `https://github.com/mali-tintash/hgate`) if hGATE moves.

Example, in Terminal:

```bash
BMAD_REF=<commit> HGATE_REF=<commit> bash ~/tintash-delivery-pipeline/install.sh ~/projects/my-project
```

Each `<commit>` is the full commit ID you want, from the BMad or hGATE repository.

**Important:** these settings only apply to parts that are not installed yet. Because a
re-run keeps BMad and the hGATE files that exist, setting them on an existing project
changes nothing. `.tintash-pipeline` records the versions that were actually installed. To move an
existing project to a new hGATE version, first remove the hGATE parts, then re-run:

```bash
cd ~/projects/my-project
rm -rf .github/skills/{hgate-guide,domain-exploration,architecture-decision-exploration,bc-refinement,bc-review,bc-implementation,bc-enhancement,cross-bc-validation}
rm -rf tools/{bdd-traceability,verify-spec,shared,project-projection,project-status,gherkin-viewer,business-verification}
```

Only remove those names. Your areas also live in `.github/skills/`, and must stay. Then run
the installer with the new `HGATE_REF`, check `git diff`, run `npm run verify:spec` and
`npm run verify:bdd`, and commit. Upgrading BMad in an existing project goes through BMad's
own update (`/bmad` inside Claude Code offers it). Agree any upgrade with the pipeline owner
first, and do it between areas, not in the middle of one.

When BMad offers an update during normal work, decline it unless the pipeline owner has
released a version that uses it.

## Release checklist (pipeline owner)

1. Make the change in `install.sh` or `pipeline/`. If BMad or hGATE versions change, update
   the defaults of `BMAD_VERSION`, `BMAD_REF` and `HGATE_REF` in `install.sh`, and check that
   the skill names `/pipeline` uses still exist (BMad renamed `bmad-ingest` to `bmad-distill`).
2. Bump `VERSION` (for example `1.0.0` to `1.0.1` for fixes, `1.1.0` for new behaviour,
   `2.0.0` when projects must change something by hand).
3. Add an entry to `CHANGELOG.md`: what changed and anything users must do.
4. Update the docs and the version table in `README.md`.
5. **Run the self-test:** `bash tests/team-test.sh` (offline, seconds), then `bash tests/self-test.sh` (the repo's `self-test` GitHub check
   runs it too, on Linux). It installs into a throwaway project and checks the result.
   Because it runs on Linux, also do the next step on a Mac.
6. **Test on an empty folder, on a Mac.** In Terminal:

   ```bash
   rm -rf /tmp/pipeline-test && mkdir /tmp/pipeline-test
   bash ~/tintash-delivery-pipeline/install.sh /tmp/pipeline-test
   cd /tmp/pipeline-test && git add -A && git commit -qm install && npm run pipeline
   ```

   Expect `Stage 0: Setup`. Check that `.claude/skills/` has every skill `/pipeline` names
   (`bmad`, `bmad-agent-pm`, `bmad-agent-po`, BMad's note skill, and the hGATE skills): the
   BMad npm version does not fully pin which skills BMad downloads. Then run `claude`,
   `/pipeline` and take the Brightdesk sample through at least stage 3.
7. **Test an update.** Re-run the installer on a project made with the previous version.
   Check that only the files listed above changed, and that `npm run pipeline` still
   reports the right stage.
8. Check every relative link in the docs still points to a file.
9. Commit, tag (`git tag v1.0.1 && git push --tags`) and tell the teams what changed and
   whether they need to update.
