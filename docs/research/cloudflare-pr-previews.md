# Research: disposable per-PR previews on Cloudflare Workers

Ticket: [#53](https://github.com/chrisgocode/staffer/issues/53). Researched 2026-12-02 against Cloudflare's docs (page `dateModified` values from 2026-11-06 to 2026-11-30) and the Wrangler changelog, which was at 4.170.0. This note reports facts and trade-offs. It doesn't pick a design.

## Today's behaviour, for comparison

`.github/workflows/preview.yml` deploys a labelled PR (`preview` label) to a Convex preview backend `pr-<n>`, then to a Vercel preview. It passes `NEXT_PUBLIC_CONVEX_URL` twice: at build time, because the client inlines it, and at runtime, because `middleware.ts` reads it. Removing the label, or closing the PR, deletes both. Any Cloudflare option has to cover the same things: a per-PR value for that URL at both build time and runtime, a URL the workflow can capture for `SITE_URL` and the PR comment, and a full delete.

## Three mechanisms, not two

The ticket names two options. Cloudflare's docs now describe a third, purpose-built feature, and they steer users toward it and away from the second:

1. **A separate Worker per PR**: `wrangler deploy --name staffer-pr-<n>`, removed with `wrangler delete`.
2. **Version URLs with aliases on one Worker**: `wrangler versions upload --preview-alias pr-<n>`. The docs now call these "Version URLs" ("previously called preview URLs").
3. **Workers Previews**: `wrangler preview --name pr-<n>`, removed with `wrangler preview delete`. This is a separate feature that gives each branch its own vars, secrets, bindings and URL under one Worker.

The Version URLs page says: "Version URLs are not Previews." A Version URL "runs one uploaded version against your production resources". The Compare workflows page says Version URLs shouldn't be used for branch testing, and it recommends moving from `--preview-alias` to Previews. ([Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/), [Compare workflows](https://developers.cloudflare.com/workers/previews/compare-workflows/))

## Comparison

| | 1. Worker per PR | 2. Version URL + alias | 3. Workers Previews |
|---|---|---|---|
| URL | `staffer-pr-<n>.<sub>.workers.dev` | `pr-<n>-staffer.<sub>.workers.dev` | `pr-<n>-staffer.<sub>.workers.dev`, plus `<deploy-id>-staffer.<sub>.workers.dev` for each deploy. On a custom domain: `pr-<n>.<host>` |
| Can it be deleted on PR close | Yes, `wrangler delete --name …` deletes the whole Worker | **No.** There is no command to delete a version or an alias | Yes, `wrangler preview delete --name pr-<n>` deletes "a Preview and all its deployments" |
| Do old versions linger | No, they go with the Worker | Yes. Uploads are kept for 30 days, and the 100 most recent are kept indefinitely | Up to 100 deployments per Preview, all removed by the delete |
| Free plan cap | 100 Workers per account, shared with production and helper Workers | 1000 aliases per Worker (the least recently deployed is evicted). The version cap is retention, not a hard limit | 100 Previews per Worker (500 on Paid). At the cap, the least recently deployed Preview is deleted |
| Its own vars | Yes, it's its own Worker (`--var`, or its own config) | Each version carries its own config, so `--var` on upload, but it shares **production** secrets and bindings | Yes, the docs say so explicitly: `previews.vars`, `wrangler preview secret put --name` |
| `workers.dev` / custom domain | Uses its own `workers.dev` route. Adding `routes` turns `workers_dev` off by default | `workers.dev` only. It follows the `workers_dev` setting unless `preview_urls` is set | `workers.dev` (needs `preview_urls = true`) or a wildcard custom-domain route with `previews_enabled: true` |
| Token scopes | Workers Scripts Edit, plus the usual Wrangler reads | Same | Docs: "edit Workers Scripts and the resources used by the Preview" |

The sections below give the detail and a source for each cell.

## 1. A separate Worker per PR

- **URL.** Every Worker gets `<WORKER_NAME>.<SUBDOMAIN>.workers.dev`. Names can be up to 63 characters, using alphanumerics and dashes, with no dash at the start or end. ([workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/))
- **Create.** `wrangler deploy --name <name>` takes `--var key:value` ("If defined in both places, this flag's values will be used") and `--secrets-file`. ([Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/))
- **Delete.** `wrangler delete [--name] [--dry-run]` is described as "Delete your Worker and all associated Cloudflare developer platform resources." The commands page doesn't define "associated", has no `--force` flag, and doesn't say what happens to other Workers' service bindings. Changelog 4.157.0 says the command offers to delete the Worker's Container apps too, and 4.129.0 says it tolerates missing permissions during its cleanup checks. Both are from the changelog summary, not verbatim.
- **Limits.** 100 Workers per account on Free and 500 on Paid. Each Worker gets 64 vars on Free (secrets and text combined) and 128 on Paid. ([Limits](https://developers.cloudflare.com/workers/platform/limits/)) The pricing page has no per-Worker charge. ([Pricing](https://developers.cloudflare.com/workers/platform/pricing/))
- **Gotchas.**
  - Production, the OpenNext cache helper Worker and every open labelled PR all count toward the 100.
  - If the production config uses `routes`/a custom domain, `workers_dev` is inferred `false` on the next deploy unless it is set explicitly. A per-PR deploy reusing that config gets no URL unless it sets `workers_dev = true`. ([workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/))
  - Secrets don't carry over. Each PR Worker needs them set again, by `--secrets-file` or `wrangler secret put --name`.

## 2. Version URLs and aliases on one Worker

- **URL.** A Version URL is `<version-prefix>-<worker>.<sub>.workers.dev`. An aliased one is `<alias>-<worker>.<sub>.workers.dev`. Version URLs only work on `workers.dev`: "You cannot configure Version URLs to run on a subdomain other than `workers.dev`." ([Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/))
- **Alias rules.**
  - Aliases "may only be created during version upload".
  - They use lowercase letters, digits and dashes, and must start with a letter.
  - Alias plus Worker name plus the dash must be 63 characters or fewer.
  - "Only the 1000 most recently deployed aliases are retained."
- **Delete.** There is **no** documented command or API for deleting a version or an alias. The `versions` subcommands are `upload`, `deploy`, `list`, `view` and `secret`. ([Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/)) Versions are kept for 30 days, except that the 100 most recent and any deployed version are always kept. When a version is deleted, its URL and aliases stop working. "An alias does not prevent its version from being deleted." ([Versions & deployments](https://developers.cloudflare.com/workers/versions-and-deployments/)) So a closed PR's alias keeps serving until retention removes its version, and while it is among the 100 most recent, that can take indefinitely long.
- **Vars.**
  - `versions upload` takes `--var`. Without `--keep-vars`, it replaces vars with the config's.
  - "Secrets are never deleted by deployments."
  - A version URL "uses that Worker version's existing configuration and resources instead of creating a separate environment", meaning production secrets and bindings.
- **Enabling.** If `preview_urls` is omitted, Version URLs follow the `workers_dev` setting. Turning off `workers.dev` "does not disable Version URLs, Preview URLs, or Deployment URLs".
- **Other limits and gotchas.**
  - There are no Version URLs for Workers that implement a Durable Object.
  - There are no logs through Workers Logs, `wrangler tail` or Logpush.
  - Version URLs are public unless Cloudflare Access is put in front.
  - Uploads share the production Worker's version history. Each PR push is a version, and the 100-version window for deploy and rollback is shared with production releases.
- **Capturing the URL.**
  - The commands page doesn't say whether `versions upload` prints the alias URL. Its `WRANGLER_OUTPUT_FILE_PATH` example shows only `version_id`.
  - The wrangler-action README documents no URL output for `versions upload`.
  - The alias URL can be built from the alias, the Worker name and the account subdomain instead.

## 3. Workers Previews (`wrangler preview`)

- **Status and version.**
  - The Get started page says it needs Wrangler 4.135.0 or later, installed as a project dependency.
  - The wrangler-action README says "Workers Previews require Wrangler 4.136.3 or newer."
  - It is open beta: changelog 4.134.0 marks the `wrangler preview` commands as open beta (changelog summary). Fixes are still landing, for example 4.166.0, "Recover when concurrent `wrangler preview` builds try to create the same Preview name."
  - It's on Free and Paid. Workers Builds is optional and only adds the automatic PR comments. ([Previews](https://developers.cloudflare.com/workers/previews/), [Get started](https://developers.cloudflare.com/workers/previews/get-started/))
- **URL.**

  | Host | Preview URL | Per-deploy URL |
  |---|---|---|
  | workers.dev | `<preview-name>-<worker>.<sub>.workers.dev` | `<deployment-id>-<worker>.<sub>.workers.dev` |
  | Custom domain | `<preview-name>.<host>` | `<deployment-id>-<preview-name>.<host>` |

  The Preview URL always serves the latest deploy. On `workers.dev` it needs `preview_urls = true`. On a custom domain it needs a route with `previews_enabled: true` (`enabled: false` keeps it preview-only). Cloudflare creates a wildcard DNS record and certificate for it, and the docs suggest a dedicated host such as `previews.example.com`. If neither is on, the Preview has no URL. ([Custom domains for Previews](https://developers.cloudflare.com/workers/previews/custom-domains/))
- **From CI.**
  - Run `npx wrangler preview --name "pr-<n>" --json`. The docs read the URL from `.preview.urls[0]`, and that is the only JSON path they document.
  - `cloudflare/wrangler-action` with `command: preview --name pr-<n>` exposes `preview-url`, `preview-deployment-url`, `preview-name`, `preview-id` and `preview-deployment-id`, and sets `deployment-url` to the stable Preview URL. ([wrangler-action](https://github.com/cloudflare/wrangler-action))
- **Delete.** `npx wrangler preview delete --name pr-<n> --skip-confirmation` deletes "a Preview and all its deployments", plus the Preview's Durable Object namespace. Container apps can survive and need cleaning up by hand. The docs don't say what happens to data in shared KV, D1 or R2. There's no time-based expiry. ([Resources](https://developers.cloudflare.com/workers/previews/resources/))
- **Vars, secrets and bindings.**
  - Previews don't inherit production settings. Vars go in a `previews` block of the Wrangler config, for example `previews.vars`. Each branch's own config is the source of truth.
  - Secrets go through `wrangler preview base-config secret put`, which new Previews get at creation, or `wrangler preview secret put --name <preview>`. Each secret command makes a new deployment. Changing the base config doesn't touch Previews that already exist.
  - Storage bindings need a `previews` entry pointing at preview-safe resources.
  - Service bindings always call another Worker's deployed version, not its Preview. ([Configuration](https://developers.cloudflare.com/workers/previews/configuration/))
- **Passing a per-PR runtime var.** This is the open question for `NEXT_PUBLIC_CONVEX_URL`, and the sources conflict:
  - Changelog 4.132.0 (summary) mentions `--secrets-file` and `--var` for `wrangler preview`, marked private beta.
  - The current commands page and the Previews pages list neither flag.
  - Documented routes are: write the value into `previews.vars` before running `wrangler preview`, or use `wrangler preview secret put --name pr-<n>`, which costs an extra deployment.
- **Limits.** 100 Previews per Worker on Free and 500 on Paid. 100 deployments per Preview. At either cap the least recently deployed one is evicted. Pricing isn't stated anywhere on the Previews pages.
- **Other gotchas.**
  - Preview URLs are public unless Access is put in front. Preview URLs on `workers.dev` get `X-Robots-Tag: noindex`, and those on a custom domain don't.
  - `wrangler tail` can't target a Preview.
  - Cron Triggers and Queue consumers don't run on a Preview.
  - Changelog 4.163.0 says `wrangler preview` "refuse[s] to run in a project that has Cloudflare Build Output". No page explains what Build Output is, or whether OpenNext or vinext output counts. **This needs checking against the chosen Next.js adapter before relying on Previews.**

## Shared facts that matter for staffer

- **Build-time inlining.** `NEXT_PUBLIC_CONVEX_URL` is inlined by `next build`, so every option needs a separate build for each PR with the PR's Convex URL in the build env. A per-version or per-Preview var only covers the runtime read in `middleware.ts`. OpenNext's env-var guide says `NEXT_PUBLIC_` values must be available to the Next build. It recommends runtime vars be set in the dashboard, plus `--keep-vars` so deploys don't wipe them. ([OpenNext env vars](https://opennext.js.org/cloudflare/howtos/env-vars))
- **OpenNext CLI.**
  - `opennextjs-cloudflare deploy` runs `wrangler deploy` and `upload` runs `wrangler versions upload`. Both accept Wrangler options passed through.
  - The OpenNext CLI page has no mention of `--preview-alias` or `wrangler preview`.
  - Both commands first run `populateCache remote`, which deploys a helper Worker. That fails when the `workers.dev` subdomain is behind Access unless `CLOUDFLARE_ACCESS_CLIENT_ID`/`SECRET` are set. ([OpenNext CLI](https://opennext.js.org/cloudflare/cli))
- **Adapter.** Cloudflare's Next.js guide now recommends vinext as the default and lists OpenNext as a fallback. ([Next.js guide](https://developers.cloudflare.com/workers/frameworks/framework-guides/nextjs/))
- **Token.**
  - CI needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. ([GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/))
  - The "Edit Cloudflare Workers" template grants:
    - Account: Workers Scripts Write, Workers KV Storage Write, Workers R2 Storage Write, Workers Tail Read, Account Settings Read.
    - Zone: Workers Routes Write.
    - User: User Details Read, User Memberships Read. ([Token templates](https://developers.cloudflare.com/fundamentals/api/reference/template/))
  - No page names a separate permission for `wrangler delete`, `wrangler preview delete` or the `workers.dev` subdomain. Changelog 4.136.1 (summary) says Wrangler no longer needs account-level subdomain permission to show Worker and version URLs.
  - Zone-level Workers Routes is only needed for a custom-domain or route setup.
- **Convex `SITE_URL`.** Option 3's Preview URL and option 1's `workers.dev` URL stay the same across pushes, as `pr-<n>` does on Convex today. That matches how the workflow currently sets `SITE_URL` on each run.

## Open questions this research didn't settle

1. Does `wrangler preview` accept `--var` today, or only `previews.vars` in config? The changelog and the docs disagree.
2. Does `wrangler preview` run on an OpenNext or vinext build, given the 4.163.0 "Cloudflare Build Output" guard?
3. Is there a price for Previews beyond normal Workers usage? Nothing in the docs says.
4. Does `versions upload` print the alias URL, or write it to the output file?
