# Holiday scraper

A Cloudflare Cron Worker (`nc-staffer-holiday-scraper`) that runs every Monday at 06:00 UTC. It reads BU's academic calendar from the registrar's WordPress JSON (page 1370), checks the result, and uploads semesters and holidays to Convex through `POST /calendar/uploadSemesters` and `POST /calendar/uploadHolidays`.

- **On failure** (BU unreachable, a non-200 from Convex, nothing found, or a failed check), it opens a `bug` issue titled "Holiday scraper run failed", or comments on the open one. Then it rethrows, so Cron Events shows the run as failed. A failed check uploads nothing.
- **On layout drift** that still passes every check, it uploads as usual and opens a "BU calendar layout changed" issue, unless one is already open.
- **On a successful run**, it comments "Run on YYYY-MM-DD succeeded" on the open "Holiday scraper run failed" issue and closes it. When the layout no longer drifts, it does the same for the open "BU calendar layout changed" issue. If GitHub can't be reached, it only logs, so an open issue always means "still broken" or "GitHub was down since".

It has no fetch handler.

## Develop

```sh
bun install
bun run typecheck
bun test
```

## Run locally

Put the secrets in `.dev.vars` (git-ignored):

```sh
CONVEX_API_KEY=...
GITHUB_TOKEN=...
```

Then start the Worker and trigger the cron:

```sh
bun run dev   # wrangler dev --test-scheduled
curl "http://localhost:8787/__scheduled?cron=0+6+*+*+1"
```

A local run uploads to the `CONVEX_URL` in `wrangler.jsonc` and files real issues. To keep it local, override them, for example `bun run dev --var CONVEX_URL:http://127.0.0.1:9 --var GITHUB_REPOSITORY:you/sandbox`.

## Deploy

The `Holiday Scraper Worker` workflow tests every PR that touches this directory. On push to `main` (same paths) or a manual dispatch, it tests and then runs `wrangler deploy --secrets-file`, uploading `CONVEX_API_KEY` and `GITHUB_TOKEN` (from the `HOLIDAY_SCRAPER_GITHUB_TOKEN` secret).
