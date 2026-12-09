# Releases and previews

## Releases

Merges to `main` don't deploy. [release-please](https://github.com/googleapis/release-please) keeps a release PR open that collects every Conventional Commit merged since the last release (`feat:`, `fix:`, …) and bumps the version and `CHANGELOG.md`. Until 1.0.0, every release bumps the patch version (0.2.0 → 0.2.1), features included (`bump-patch-for-minor-pre-major` in `release-please-config.json`). The minor version (0.3.0) moves only when someone asks for it: add a `Release-As: 0.3.0` footer to a commit merged into `main`, and the release PR switches to that version. A breaking change (`feat!:` or a `BREAKING CHANGE:` footer) also bumps the minor version (`bump-minor-pre-major`). Merging that PR tags `vX.Y.Z` and runs `.github/workflows/deploy.yml`, which deploys Convex first and then Vercel production from the tag, after approval in the `Production` environment.

To redeploy or roll back, run the **Deploy** workflow by hand with an earlier release tag. Only `vX.Y.Z` tags on `main` are accepted.

### Holiday scraper

The holiday scraper Worker (`holiday-scraper/`) is the one exception: it isn't part of a release. The **Holiday Scraper Worker** workflow deploys it with `wrangler deploy` on every push to `main` that touches it, or when run by hand, after its tests pass and with no environment approval. See `holiday-scraper/README.md`.

## PR previews

Vercel's Git deployments are off for every branch (`vercel.json`), so pushing a branch deploys nothing. Add the `preview` label to a PR to deploy it to its own Convex preview backend (`pr-<number>`) and its own Worker, `nc-staffer-pr-<number>`, at `https://pr-<number>.nc-staffer.com`. The URL is posted as a comment and every later push redeploys. Removing the label, or closing or merging the PR, deletes the Worker, its custom domain and the backend.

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

### Test accounts on previews

A new preview backend has no access grants, so nobody could sign in. The **Convex** job of every preview deploy runs `previewSeed:seedPreviewAccess` (`.github/workflows/preview.yml`), which gives the emails in two GitHub repository variables an active grant:

| Variable | Grant |
| --- | --- |
| `PREVIEW_ADMIN_EMAILS` | Administrator |
| `PREVIEW_STUDENT_EMAILS` | Student, not an event manager |

Both are comma-separated lists of Google accounts, and the step is skipped with a notice when both are empty.

- **One email holds one grant**, so the admin and the student must be different Google accounts. An email in both variables fails the deploy.
- **Seeding never overwrites.** It only creates a grant for an email that has none, so a role change or revoke made in the preview survives the next push. Delete the preview (remove the label) to start over.
- **`PREVIEW_ACCESS_SEEDING` gates it.** The step sets it to `true` on the preview with the preview deploy key, and the mutation throws without it. **Never set it on production.** (`PREVIEW_OAUTH_*` can't be the gate: the **Deploy** job sets them after the **Convex** job has run the seed.)
- Production, and a preview without the variables, are bootstrapped the old way: insert the first administrator's grant from the Convex dashboard (README, Access control).

## Setup

GitHub repository secrets:

| Secret | What it is |
| --- | --- |
| `RELEASE_PLEASE_TOKEN` | Fine-grained PAT with Contents and Pull requests read/write on this repo. A PAT, because PRs opened with `GITHUB_TOKEN` don't trigger workflows. |
| `CONVEX_DEPLOY_KEY` | Convex **production** deploy key. |
| `CONVEX_PREVIEW_DEPLOY_KEY` | Convex **preview** deploy key. |
| `VERCEL_TOKEN` | Vercel access token scoped to the team. |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token. Account: Workers Scripts Edit. Zone `nc-staffer.com`: Workers Routes Edit, Zone Read, DNS Read, SSL and Certificates Read. The last three only let preview cleanup check for leftovers. |
| `PREVIEW_OAUTH_STATE_SECRET` | Signs preview OAuth states. The same value as in production Convex; see [Google sign-in on previews](#google-sign-in-on-previews). |
| `CONVEX_API_KEY` | The holiday scraper's Bearer key, equal to `HTTP_API_KEY` in production Convex. |
| `HOLIDAY_SCRAPER_GITHUB_TOKEN` | Fine-grained PAT with Issues read/write on this repo, so the holiday scraper can open issues. |

GitHub repository variables: `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (from `.vercel/project.json` after `vercel link`), `CLOUDFLARE_ACCOUNT_ID`, and `PREVIEW_ADMIN_EMAILS` and `PREVIEW_STUDENT_EMAILS` (the previews' test accounts, above).

In Convex, set the project's default environment variables for preview deployments (`AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `JWT_PRIVATE_KEY`, `JWKS`, `HTTP_API_KEY`) so each new preview backend starts configured.

In Vercel, `vercel.json` sets the build command to `bun run build`, so Vercel never runs `convex deploy` itself; the workflows pass `NEXT_PUBLIC_CONVEX_URL` to every deployment.
