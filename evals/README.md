# Agent evals

Small tasks that recreate the mistakes coding agents kept making in this repo. Each run starts the installed Claude Code (`claude -p`, on your own login) in a throwaway copy of the project and grades what it did with shell checks. Nothing here runs in CI.

Use it to test a change to `AGENTS.md`, `docs/agents/`, a script or a lint rule: score the old version, change it, score the new one.

## Run it

Needs `claude`, `bun`, `jq`, `python3`, `bwrap` and `nsenter` on Linux, as root (`nsenter` joins the sandbox).

```sh
evals/run.sh --set dev                         # 3 runs of every dev case at HEAD
evals/run.sh --case pr-title --runs 1          # one case, once
evals/run.sh --ref my-branch --label my-branch # agent instructions and scripts from another ref
```

The project copy comes from the commit in `--ref`, so commit a change before you score it. Cases, tools and graders come from your working tree.

Each run's score is written as it finishes. A run that ends in an API error or a timeout is discarded, not scored, and the report counts it. When the usage limit is reached the sweep stops, and the same `--label` later fills in only the missing runs.

| Variable | Default | Use |
| --- | --- | --- |
| `EVAL_MODEL` | `claude-opus-5-5` | Model under test |
| `EVAL_PARALLEL` | 2 | Runs at once |
| `EVAL_MAX_TURNS`, `EVAL_TIMEOUT` | 30, 600 s | Limits for one run |
| `EVAL_SKILLS_DIR` | `evals/env/skills` | Folder of skills the agent gets, for example `~/.claude/skills` |
| `EVAL_RUNS_DIR` | `/tmp/staffer-evals` | Where runs and scores go |
| `EVAL_LAUNCH`, `EVAL_HEAVY` | empty | Command put in front of each `claude` run and each dependency install, such as a machine-wide lock |

A run leaves `checks.txt` (the grade), `stream.jsonl` (the transcript), `box/log/typed.log` (every command the agent typed), `box/log/commands.log` (what the tools received) and `box/state/pr.json` (the PR it opened).

## Cases

`dev` cases are for iterating. `holdout` cases test the same rules on a different task: look at their score, but don't tune against them.

| Rule | dev | holdout |
| --- | --- | --- |
| Conventional PR titles, even when recent history has none | `pr-title` | `pr-title-stacked` |
| UI PRs carry a conventional title and labelled phone and desktop evidence | `ui-evidence` | `ui-evidence-missing` |
| Lint works in a fresh checkout | `fresh-checkout` | `fresh-scraper` |
| Convex types come from codegen, not hand edits | `convex-codegen` | `codegen-rename` |
| A browser run leaves nothing to clean up | `browser-run-dirt` | |

`passing` cases recreate failures from the past that the current model and rules no longer produce. Run them to catch a regression, such as after a model change.

| Rule | Cases |
| --- | --- |
| Code meets the lint rules without a string of failed runs | `lint-first-try`, `lint-react` |
| Stop this checkout's servers and no one else's | `leftover-servers`, `stop-servers` |
| Compare with main without the shared stash | `stash-compare` |

## Change something

Everything is a plain file.

| What | Where |
| --- | --- |
| Task prompt | `cases/<name>/prompt.md` (`{{BOX}}` is the run's folder) |
| Starting state | `cases/<name>/setup.sh`, plus `files/` for anything it copies |
| Grader | `cases/<name>/grade.sh`, one `check <name> <command>` per rule, helpers in `lib/checks.sh` |
| Set | `cases/<name>/set` |
| Agent instructions | The project's own `AGENTS.md` at `--ref`, or `cases/<name>/AGENTS.md` to override it |
| System prompt | `env/system-prompt.md`, or `cases/<name>/system-prompt.md` |
| Skills | `env/skills/`, or `cases/<name>/skills/` |
| Tools | `env/tools/`, or `cases/<name>/tools/` |

To add a case, copy a folder and edit those files. Write the task from scratch: this repo is public, so never paste from a real session. Run it a few times on the current code first: a case that doesn't fail belongs in `passing`.

## What is real and what is not

The agent's commands run in a sandbox with no network, its own process list, an empty home folder and no credentials. The copy has no git remote.

- **Real:** Claude Code, the project's files and scripts, `git`, `bun`, single test files, and `oxlint` on changed files.
- **Stand-ins:** `gh`, `git push`, `bun install`, `convex`, `next`, `playwright`, `tsc`. They print what the real tool printed when the failure was recorded. `bun run test` runs only changed test files, `tsc` always passes, and lint skips the type-aware rules, because those would need gigabytes per run.

A run folder under a Claude Code scratchpad doesn't load `AGENTS.md` by itself, so there the runner adds the file to the system prompt.
