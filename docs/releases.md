# Releases and previews

## Releases

Merges to `main` don't deploy. [release-please](https://github.com/googleapis/release-please) keeps a release PR open that collects every Conventional Commit merged since the last release (`feat:`, `fix:`, …) and bumps the version and `CHANGELOG.md`. Until 1.0.0, every release bumps the patch version (0.2.0 → 0.2.1), features included (`bump-patch-for-minor-pre-major` in `release-please-config.json`). The minor version (0.3.0) moves only when someone asks for it: add a `Release-As: 0.3.0` footer to a commit merged into `main`, and the release PR switches to that version. A breaking change (`feat!:` or a `BREAKING CHANGE:` footer) also bumps the minor version (`bump-minor-pre-major`). Merging that PR tags `vX.Y.Z` and runs `.github/workflows/deploy.yml` from the tag, after approval in the `Production` environment:

1. `convex deploy` pushes production's functions and, inside its `--cmd`, runs the OpenNext build with `NEXT_PUBLIC_CONVEX_URL` set. A failed build ships nothing, Convex included.
2. `wrangler deploy` uploads the Worker `nc-staffer`, served at `https://nc-staffer.com`. Its configuration lives only in `wrangler.jsonc`: a var or setting changed in the dashboard is overwritten on the next deploy.
3. A smoke check, retried for a minute, checks that `/` serves a script with production's Convex URL in it and that `/admin` sends a signed-out visitor to `/`. A failure fails the job but rolls nothing back.
4. The job summary shows the tag, the Convex URL and the Worker version ID, which **Roll back Worker** takes.

### Rolling back

There are two ways back, and they differ in what they touch:

- **Roll back Worker** (`.github/workflows/rollback.yml`) points `nc-staffer.com` at a Worker version Cloudflare already holds, with `wrangler rollback`. It builds nothing and leaves Convex alone, so it takes seconds. Give it a version ID from an earlier Deploy run's summary, or leave it empty for the version deployed before the current one. Use it when the regression is in the frontend and the release's Convex changes are ones the older frontend still works with (new fields, new functions).
- **Deploy** with an earlier release tag rebuilds that release and redeploys both Convex and the Worker. Use it when the older frontend can't work with the current Convex functions, or when the regression is in Convex. Only `vX.Y.Z` tags on `main` are accepted, and releases from before the move to Cloudflare (those with a `vercel.json`) are refused before Convex is touched.

Both run in the `Production` environment, so both wait for approval, and they share one concurrency group with deploys.

### Worker settings

- **Smart Placement** (`placement.mode: smart`): every server render and middleware access check calls the single-region Convex backend, so Cloudflare runs the Worker near Convex rather than near the visitor. Static assets under `/_next/static` are still served from the edge. Placement takes a few minutes of traffic to settle after a deploy; the Worker's Metrics tab in the dashboard shows whether it's placed.
- **Source maps** (`upload_source_maps`): exceptions in Workers Logs point at the original source instead of the bundled `.open-next/worker.js`.
- **Workers Logs** keep console output and one log per request (`invocation_logs`).
- **No incremental cache.** The root layout wraps every page in `ConvexAuthNextjsServerProvider`, which reads the auth cookie, so every route renders on demand and there is nothing prerendered for OpenNext to cache. Revisit `open-next.config.ts` only if a page becomes static or uses `revalidate`.

`www.nc-staffer.com` redirects to the apex with a Cloudflare Redirect Rule. The zone forces HTTPS (Always Use HTTPS and HSTS with `includeSubDomains`) and accepts TLS 1.2 or later; these are zone settings in the dashboard, not in `wrangler.jsonc`. The account's `workers.dev` subdomain is never used.

### Holiday scraper

The holiday scraper Worker (`holiday-scraper/`) is the one exception: it isn't part of a release. The **Holiday Scraper Worker** workflow deploys it with `wrangler deploy` on every push to `main` that touches it, or when run by hand, after its tests pass and with no environment approval. See `holiday-scraper/README.md`.

## PR previews

Pushing a branch deploys nothing. Add the `preview` label to a PR to deploy it to its own Convex preview backend (`pr-<number>`) and its own Worker, `nc-staffer-pr-<number>`, at `https://pr-<number>.nc-staffer.com`. The URL is posted as a comment and every later push redeploys. Removing the label, or closing or merging the PR, deletes the Worker, its custom domain and the backend.

`.github/workflows/preview.yml` splits the work so the Cloudflare token never meets PR code:

1. **Convex** deploys the PR's functions with `CONVEX_PREVIEW_DEPLOY_KEY`. It runs the PR's code with that key, so label a PR only after reading its diff.
2. **Build** runs the OpenNext build of the PR with no secrets, only `NEXT_PUBLIC_CONVEX_URL`, and uploads `.open-next` as an artifact.
3. **Deploy** checks out `main`, not the PR, and deploys the artifact with `main`'s `wrangler.jsonc`, changing only the Worker name and the custom domain. A PR's own changes to the Worker config are ignored. It then signs the preview's Convex site origin and sets `SITE_URL`, `PREVIEW_OAUTH_STATE` and `PREVIEW_OAUTH_CALLBACK_URL` on the Convex preview.

Cleanup detaches the custom domain, deletes the Worker, checks that no DNS record or certificate is left for the preview's host, and deletes the Convex preview. Each step treats "already gone" as success, so the **Preview** workflow can be run by hand with a PR number to clean up again.

Previews sit behind a Cloudflare Access application on `pr-*.nc-staffer.com` (email allowlist, one-time PIN), which the owner manages in the Zero Trust dashboard. Fork PRs never get a preview. The split protects against the PR's app code and build scripts, not against a PR that edits `preview.yml` itself: a `pull_request` run uses the PR's copy of the workflow. Only people who can push branches to this repo can do that, so read changes to `.github/` before labelling.

### Google sign-in on previews

Each Convex preview backend has a new `*.convex.site` host, and Google only redirects to pre-registered URIs, so previews sign in through a forwarder on production's Convex site ([ADR 0001](adr/0001-preview-google-sign-in-forwarder.md)):

1. The preview sends Google to production's `/api/preview-oauth/callback/google`, with a `state` that names the preview's site origin, signed by CI.
2. Production checks the signature and redirects to the preview's own `/api/auth/callback/google`, query unchanged. Anything else gets a 400.
3. The preview finishes sign-in as usual.

Previews use their own Google OAuth client, whose only redirect URI is production's forwarder, and their own JWT key pair.

| Variable | Where | What it is |
| --- | --- | --- |
| `PREVIEW_OAUTH_STATE_SECRET` | Production Convex env and GitHub repo secret | 32 random bytes that sign and verify preview states. |
| `PREVIEW_OAUTH_STATE` | Each preview's Convex env, set by CI | `bun scripts/sign-preview-state.ts <preview site origin>`, run with `PREVIEW_OAUTH_STATE_SECRET` in the environment. |
| `PREVIEW_OAUTH_CALLBACK_URL` | Each preview's Convex env, set by CI | Production's forwarder: `https://<production>.convex.site/api/preview-oauth/callback/google`. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Convex preview defaults | The preview OAuth client, never production's. |
| `JWT_PRIVATE_KEY`, `JWKS` | Convex preview defaults | A key pair used only by previews. |

Two rules keep this safe:

- **Never set `PREVIEW_OAUTH_CALLBACK_URL` or `PREVIEW_OAUTH_STATE` on production.** Real sign-ins would go through the forwarder.
- **Never put `PREVIEW_OAUTH_STATE_SECRET` in the preview defaults.** A preview could then sign a state for any origin, turning the forwarder into a redirect for PR code.

A preview without both `PREVIEW_OAUTH_*` variables signs in with plain Google, which completes only if its callback is registered with the OAuth client. Pages that don't need a signed-in user work either way.

### Demo accounts on previews

A new preview backend has no access grants, so a Google sign-in there has no access until someone inserts a grant. Every preview gets one-click demo accounts instead, so testing needs no Google account. The landing page shows **Sign in as demo admin / student / event manager** buttons when they are enabled:

| Button | Account | Lands on |
| --- | --- | --- |
| Demo admin | Administrator | `/admin` |
| Demo student | Student, not an event manager | `/student` |
| Demo event manager | Student who can manage events | `/admin` |

They are real accounts with real grants, so each one goes through the same middleware and access checks as anyone else. There is no password, so **anyone who gets past the preview's Cloudflare Access login can sign in as the demo admin**. That is acceptable because a preview backend only holds seed data. The Access login protects the site, not the Convex preview backend, whose URL is in the page.

How it works:

- **Seeding:** the **Convex** job runs `convex deploy --preview-run previewSeed:seedDemoAccounts` (`.github/workflows/preview.yml`). Convex only runs `--preview-run` on a preview, never on production. The seed creates the three accounts with active grants (through `saveGrant`), and on a brand-new preview a few events, signups and a published schedule.
- **Seeding never overwrites.** It only creates what's missing, so a role change or revoke made in the preview survives the next push, and deleted sample data stays deleted. Delete the preview (remove the label) to start over.
- **Sign-in:** a Convex Auth `ConvexCredentials` provider (`demo`) in `convex/auth.ts`, next to Google, signs in as one of the fixed accounts by name.
- **`PREVIEW_DEMO_ACCOUNTS` gates all of it.** Set it to `true` in the Convex project's **preview default environment variables**. **Never set it on production.** Without it the `demo` provider isn't registered, the seed throws (so the preview deploy fails with a message naming the variable), and the query behind the buttons answers `false`.

Production, and any deployment without the variable, is bootstrapped the old way: insert the first administrator's grant from the Convex dashboard (README, Access control).

## Setup

GitHub repository secrets:

| Secret | What it is |
| --- | --- |
| `RELEASE_PLEASE_TOKEN` | Fine-grained PAT with Contents and Pull requests read/write on this repo. A PAT, because PRs opened with `GITHUB_TOKEN` don't trigger workflows. |
| `CONVEX_DEPLOY_KEY` | Convex **production** deploy key. |
| `CONVEX_PREVIEW_DEPLOY_KEY` | Convex **preview** deploy key. |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token, used by production deploys, previews and the holiday scraper. Account: Workers Scripts Edit. Zone `nc-staffer.com`: Workers Routes Edit, Zone Read, DNS Read, SSL and Certificates Read. The last three only let preview cleanup check for leftovers. |
| `PREVIEW_OAUTH_STATE_SECRET` | Signs preview OAuth states. The same value as in production Convex; see [Google sign-in on previews](#google-sign-in-on-previews). |
| `CONVEX_API_KEY` | The holiday scraper's Bearer key, equal to `HTTP_API_KEY` in production Convex. |
| `HOLIDAY_SCRAPER_GITHUB_TOKEN` | Fine-grained PAT with Issues read/write on this repo, so the holiday scraper can open issues. |

GitHub repository variable: `CLOUDFLARE_ACCOUNT_ID`.

Push notifications need a VAPID key pair in Convex. Generate one with `bunx web-push generate-vapid-keys` and set it on production and in the preview defaults:

| Variable | What it is |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Public key. Browsers subscribe with it, so changing it drops every device's subscription. |
| `VAPID_PRIVATE_KEY` | Private key that signs each push. |
| `VAPID_SUBJECT` | Optional contact for push services, as `mailto:` or `https:`. Defaults to `mailto:noreply@nc-staffer.com`. |

Without the keys, the inbox works as usual and the bell doesn't offer notifications.

In Convex, set the project's default environment variables for preview deployments (`AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `JWT_PRIVATE_KEY`, `JWKS`, `HTTP_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `PREVIEW_DEMO_ACCOUNTS=true` for the demo accounts above) so each new preview backend starts configured.

In production Convex, `SITE_URL` is `https://nc-staffer.com`: where Convex Auth sends the browser back to after sign-in.
