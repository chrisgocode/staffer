# AGENTS.md

## Commands and titles

- **Titles**: PR titles and commit subjects are conventional commits with a scope, `type(scope): summary`, such as `fix(signup): keep the note after an error`. Types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`. release-please builds the changelog from them, so use this form even where recent history or the branch's other commits don't.
- **Lint**: `bun run lint --fix`. It installs the scraper's dependencies when they are missing and corrects spacing itself. Code carries no comments: let names say it.
- **Input of unknown shape** (JSON, uploads, API responses): parse it with a zod schema, as `lib/new-version.ts` does, and type the raw argument as a recursive `JsonValue`. Lint rejects `unknown` parameters and hand-written `typeof` checks.
- **Convex types**: run `bun run codegen` after adding, renaming or removing a file in `convex/`. It writes `convex/_generated` and needs no Convex account.
- **Packages**: `bun install` and `bunx`, in `holiday-scraper/` too.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for chrisgocode/staffer and are handled through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Testing practice

Three test seams (Convex functions, screen logic modules, browser smoke), the red → green loop, and the mocking, naming and locator rules. Read it before writing a test. See `docs/agents/testing.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and one `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### UI screenshot evidence

Every UI change requires screenshot evidence in the PR description. Capture the running app with realistic test data on phone (375×667) and desktop (1280×800). Show before and after at matching sizes for changed screens, and show each new screen and materially different state. Include error and empty states when changed.

Keep screenshots out of Git. Save PNGs in a temporary directory and attach them directly to GitHub. Use a GitHub CLI version that lists `--attach` in `gh pr edit --help`. In the full PR body, use labeled tables under Evidence with Markdown images such as `![Phone before](./before.png)`. From the directory containing the files, run:

```sh
gh pr edit "$PR" --repo chrisgocode/staffer --body-file body.md --attach ./before.png --attach ./after.png
```

Use the same paths in Markdown and the flags so GitHub CLI replaces the links in place. Attach up to 50 files per command. For additional batches, start from the latest published body to preserve uploaded URLs. If the CLI lacks attachment support, drag the files into the GitHub PR editor.

Inspect the captures, verify every attachment URL and read back the PR body before handing it over. Check for local paths even if only some uploads failed. Refresh screenshots when the UI changes. Test results supplement screenshots. If capture or publication fails, report the blocker and keep the PR pending until the evidence is available.

## PostHog

PostHog error tracking reports only from production. Dev, preview and browser-test deployments have no project token, so they send nothing.

- Browser: `instrumentation-client.ts` starts PostHog. Surveys are turned off there (`disable_surveys`), so remove that before running one. `components/ConvexClientProvider.tsx` reports failed mutations and actions, `components/error-boundaries.tsx` reports what a failed section catches, and `app/error.tsx` reports what reaches the error page. Intentional `ConvexError`s are not reported (`lib/error-report.ts`).
- Convex: on the free plan a failed query or mutation rolls back anything it sends, so only actions and HTTP actions report, through `reportError` in `convex/errorTracking.ts`.
- Worker: `proxy.ts` reports a failed access check.
- Relay: the browser sends to `/relay` on our own domain so ad blockers don't drop it. `app/relay/[...path]/route.ts` forwards only PostHog's own headers (`lib/posthog-relay.ts`), never sign-in cookies.

Feature usage is recorded from Convex mutations with `recordFeatureUse` in `convex/analytics.ts`, after the mutation's checks pass, so a refused or failed mutation records nothing. Event names are the `FeatureUse` type there: add a name before recording a new one. Properties hold IDs and counts, never names, emails or other personal details.

In the browser, every event carries `app_display` (`installed` or `browser`, from `lib/installed-app.ts`), and people who open the installed app get the person property `app_installed`.

Production gets the token in two places. The browser build reads `POSTHOG_PROJECT_TOKEN` from the Production environment's variables in `deploy.yml`. Convex reads `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` (`https://us.i.posthog.com`) from the production deployment's environment variables, set by hand in the Convex dashboard: the deploy key can't write them.

<!-- posthog:setup:start -->
This folder sends data to PostHog project 629995 on https://us.posthog.com, set in `posthog.json`. Start PostHog tasks with these commands:

- Debugging errors (error tracking): `hog skills read instrument-error-tracking`
- Adding tracking for a new feature: `hog skills read instrument-product-analytics`
- Feature flags and experiments: `hog skills read instrument-feature-flags`, `hog skills read instrument-experiments`
- Logs, metrics, and tracing (APM): `hog skills read instrument-logs`, `hog skills search metrics`, `hog skills read instrument-tracing`
- Querying data from other tools (data warehouse): `hog skills read instrument-data-warehouse`
- Tracking how agents use an MCP server (MCP analytics): `hog skills read instrument-mcp-analytics`
- Checking metrics or answering product questions: `hog query run "<HogQL>"` (see `hog skills search query data` for how to write HogQL)
- Sending PostHog's browser requests through the app's own domain (reverse proxy): `hog skills read instrument-reverse-proxy`
- Anything else: `hog skills search <keywords>`
<!-- posthog:setup:end -->
