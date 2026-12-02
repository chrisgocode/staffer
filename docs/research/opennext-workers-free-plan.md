# Can OpenNext run this Next 16 app on the Workers free plan?

Research for [#52](https://github.com/chrisgocode/staffer/issues/52). Researched 2026-12-02. This file reports facts and options only. The hosting decision is left to a later ticket.

**Short answer:** Yes, most likely. `@opennextjs/cloudflare@1.20.19` builds this app unchanged and the Worker is far under every size limit (**measured**). Middleware runs and redirects unauthenticated users (**measured locally** with `wrangler dev`). Two things are still unproven:

- **CPU time per request on the Free plan (10 ms).** Every route is dynamic, so every page load runs SSR in the Worker. This was not measured, because local `workerd` does not enforce CPU limits.
- **The Convex Auth sign-in round trip against a real Convex deployment.** This was not tested.

## How it was tested

The repo was copied at `8150898` into a scratch directory. Then:

1. Added `@opennextjs/cloudflare@1.20.19` and `wrangler@4.170.0`, the latest versions on npm on 2026-12-02.
2. Wrote a default `open-next.config.ts` (`defineCloudflareConfig()`, no cache overrides).
3. Wrote a `wrangler.jsonc` with `nodejs_compat`, `global_fetch_strictly_public`, the `ASSETS` binding, and `compatibility_date: 2026-11-01`.
4. Set `NEXT_PUBLIC_CONVEX_URL` to a placeholder.
5. Ran `npx opennextjs-cloudflare build`, then `wrangler deploy --dry-run`, then `wrangler dev`.

No source files were changed.

| Measurement | Result |
|---|---|
| Build | Succeeded. Next printed `⚠ The "middleware" file convention is deprecated. Please use "proxy" instead.` |
| Route table | All 10 routes are `ƒ (Dynamic)`, plus `ƒ Proxy (Middleware)` |
| Worker upload (`wrangler deploy --dry-run`) | **7,670 KiB uncompressed / 1,676 KiB gzip** |
| Static assets (`.open-next/assets`) | 2.3 MB, served by Workers Static Assets |
| `GET /` (wrangler dev) | 200 |
| `GET /student`, `GET /admin` with no session | 307 → `/`, so the middleware ran on Workers |
| `GET /unauthorized` | 200 |
| esbuild warnings | Repeated `Duplicate key "options"` warnings from a bundled dependency. They do not break anything. |

## Findings by scope item

### 1. Next 16.4 support

- `@opennextjs/cloudflare@1.20.19` declares the peer range `next: '>=15.5.29 <16 || >=16.4.5'` (npm registry). The repo pins `next@16.4.6`, which is inside that range.
- OpenNext says: "All minor and patch versions of Next.js 16 and the latest minor of Next.js 15 are supported." ([opennext.js.org/cloudflare](https://opennext.js.org/cloudflare))
- `typedRoutes` only affects type-checking and the build passed with it on.
- Turbopack dev (`next dev --turbopack`) is unaffected. OpenNext only wraps `next build` output, and local dev stays on `next dev`.

### 2. Middleware and Convex Auth

- OpenNext lists Middleware as supported. Node Middleware, meaning Next 16's `proxy.ts`, has had "experimental support since `@opennextjs/cloudflare` 1.20.3". ([opennext.js.org/cloudflare](https://opennext.js.org/cloudflare))
  - The repo's edge-style `middleware.ts` is the stable path.
  - Moving to `proxy.ts` would put it on the experimental path.
- Next 16 still accepts `middleware.ts` but prints a deprecation warning (**measured**, see the build row above). This is a future migration item, not a blocker.
- **Measured:** `convexAuthNextjsMiddleware` with `createRouteMatcher` ran inside the Worker, and `nextjsMiddlewareRedirect` returned a 307 for protected routes without a session.
- **Not tested:** a real sign-in. That needs a live Convex deployment, and covers:
  - the middleware proxying `POST /api/auth` to Convex,
  - setting the session cookies,
  - `convexAuth.isAuthenticated()` returning true.
- What the Convex Auth docs say ([labs.convex.dev/auth/authz/nextjs](https://labs.convex.dev/auth/authz/nextjs)):
  - They don't name a runtime, and they don't mention Cloudflare, edge vs Node, or `proxy.ts`.
  - They say "`ConvexAuthNextjsServerProvider` uses cookies to store authentication state".
- The Convex Auth [CHANGELOG](https://github.com/get-convex/convex-auth/blob/main/CHANGELOG.md):
  - It has no Next 16 or `proxy` entry. "Support for Next.js 15" arrived in 0.0.75, and "works with Cache Components" in 2.0.0.
  - The repo is on `^0.0.94`, but the changelog's latest release is 2.x. That gap is a separate upgrade question.
- **Consequence:** `ConvexAuthNextjsServerProvider` in `app/layout.tsx` reads cookies, so Next marks every route dynamic. No page is prerendered, and every HTML request is SSR inside the Worker. This matters for CPU time (item 5) and for caching (item 7).

### 3. `next/image`

There are four `next/image` call sites:

| Call site | Source | Optimized? |
|---|---|---|
| `app/unauthorized/page.tsx` | local SVG | No. `get-img-props.js` sets `unoptimized` for `.svg` sources unless `dangerouslyAllowSVG` is on. |
| `components/admin/admin-header.tsx` | local SVG | No, same reason |
| `components/student/student-header.tsx` | local SVG | No, same reason |
| `components/ui/avatar-upload.tsx` | remote avatar from `*.convex.cloud` or `lh3.googleusercontent.com` | **Yes. This is the only one that goes through `/_next/image`.** |

The `AvatarImage` uses in the headers are Radix Avatar, not `next/image`.

The options for the avatar:

| Option | How | Free-plan cost |
|---|---|---|
| **Cloudflare Images binding** | Add `"images": { "binding": "IMAGES" }` in wrangler. `remotePatterns` is still respected. `minimumCacheTTL` is not supported. ([howto](https://opennext.js.org/cloudflare/howtos/image)) | "up to 5,000 unique transformations each month for free". Past that, new transformations return error `9422`, cached ones keep being served, and "You will not be charged for exceeding the limits in the Free plan." ([Images pricing](https://developers.cloudflare.com/images/pricing/)) |
| **No binding** (the default) | The adapter's `images.js` template says "Image optimization is disabled and the original image is returned if `env.IMAGES` is undefined." | Free, but each image request is a Worker request that fetches the original. |
| **Custom loader** (`/cdn-cgi/image/...`) | Needs Cloudflare Images enabled on a zone, plus `loader: "custom"`. The simple loader "does not respect" `remotePatterns`, so allowed origins are set in the dashboard. ([howto](https://opennext.js.org/cloudflare/howtos/image)) | Same 5,000/month free transformations. Requests skip the Worker. |
| **`unoptimized`** on that one `<Image>`, or globally | The browser loads the Convex or Google URL directly. | $0, and the request does not hit the Worker. Avatars are 128×128 and may already be small. |

### 4. `next/font/google`

"CSS and font files are downloaded at build time and self-hosted with the rest of your static assets. No requests are sent to Google by the browser." ([Next.js font docs](https://nextjs.org/docs/app/api-reference/components/font))

- **Measured:** the build with the three Google fonts in `app/layout.tsx` succeeded. The font files ship in `.open-next/assets`.
- The only requirement is network access during the build, which Workers Builds and GitHub Actions both have.

### 5. Free-plan fit

The limits, from [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [pricing](https://developers.cloudflare.com/workers/platform/pricing/):

| Limit | Free | Paid | This app |
|---|---|---|---|
| Worker size | **64 MiB uncompressed** | 64 MiB | 7.5 MiB (**measured**). Fits. |
| CPU time per HTTP request | **10 ms** | 30 s default, up to 5 min | **Unmeasured. This is the main risk.** |
| Requests | 100,000/day, reset at midnight UTC. Over the limit returns error 1027. | Usage-based | Depends on traffic. Static asset requests are "free and unlimited" and don't count. |
| Startup time | 1 s | 1 s | Unmeasured. `wrangler dev` started fine. Deploy validates it. |
| Subrequests per invocation | 50 | 10,000 | Fine. The middleware makes at most a few calls to Convex. |
| Memory | 128 MB | 128 MB | Not measured |

**The size limit changed.** The ticket's "3 MiB free vs 10 MiB paid, compressed" is out of date:

- Cloudflare's changelog for [2026-09-04](https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/), "Deploy larger Workers — up to 64 MiB for both free and paid plans", says the old check "rejected deploys over 3 MB (Free) or 10 MB (Paid). That limit has been removed."
- The limits page now says "There is no compressed size limit. Only the uncompressed bundle size counts."
- OpenNext's [overview](https://opennext.js.org/cloudflare) and [troubleshooting](https://opennext.js.org/cloudflare/troubleshooting) pages still cite 3 MiB and 10 MiB. Those pages are stale.
- Even under the old rules, the measured 1,676 KiB gzip would have fit within 3 MiB.

**CPU time.** Every page load is SSR because of item 2. A Free-plan request that goes over 10 ms of CPU fails. Network wait time, such as the middleware's `fetch` to Convex, does not count toward CPU. Neither OpenNext's overview nor its get-started page says anything about the Free plan or CPU.

Ways to find out, or to reduce the risk:

- (a) Deploy to a Free-plan Worker and read the CPU time per request in Workers Observability or `wrangler tail`.
- (b) Make pages static. Read auth on the client only, or move `ConvexAuthNextjsServerProvider` lower in the tree so most routes can prerender. Static HTML is then served from assets, with no Worker CPU and no request quota.
- (c) Workers Paid, at $5/month minimum. This removes the 10 ms limit.

If the Worker ever grows too large, OpenNext recommends analyzing `handler.mjs.meta.json` with the esbuild bundle analyzer ([troubleshooting](https://opennext.js.org/cloudflare/troubleshooting)).

### 6. `NEXT_PUBLIC_*` and runtime vars

From [opennext.js.org/cloudflare/howtos/env-vars](https://opennext.js.org/cloudflare/howtos/env-vars):

- **`NEXT_PUBLIC_*` values are inlined at build time.** With Workers Builds, they must be set under "Build variables and secrets". With GitHub Actions, they must be in the build step's env.
  - The repo's only one is `NEXT_PUBLIC_CONVEX_URL`, used in `components/ConvexClientProvider.tsx`.
  - Changing it means rebuilding. Editing a dashboard var will not change it.
- **Runtime vars and secrets** should be set "in the Cloudflare dashboard". Deploy with `--keep-vars` so that deploys don't wipe them.
- **Local development:**
  - Use `.env*` files, which work for both `next dev` and `wrangler dev`.
  - `NEXTJS_ENV` in `.dev.vars` picks which `.env` applies, and production is the default.
  - Wrangler `vars` and `.dev.vars` values are "not available while using `next dev`".
- **Convex Auth server variables:** Convex Auth's Next.js server helpers read `CONVEX_SITE_URL` or `NEXT_PUBLIC_CONVEX_URL` at runtime. Their exact var needs were not checked here. Because `NEXT_PUBLIC_CONVEX_URL` is inlined at build time, it should be available either way.

### 7. ISR / incremental cache

- "SSR route will work out of the box without any caching config." Everything else on the caching page "only concerns SSG/ISR and the data cache". ([opennext.js.org/cloudflare/caching](https://opennext.js.org/cloudflare/caching))
- The app uses none of these:
  - No `revalidate`, `revalidateTag`, or `revalidatePath`. A grep of `app/` found none.
  - No prerendered routes. All are `ƒ`.
- So it needs **no R2 incremental cache, no D1 tag cache, and no Durable Object queue**. The build ran with the default config and served pages.
- If routes later become static, the read-only static-assets cache is enough for SSG. It supports no revalidation.
- The caching page says KV is "not recommend[ed] … because it is eventually consistent".

## Open risks

1. **10 ms CPU per request on Free.** Unmeasured, and every page is SSR. This is the deciding unknown, and it needs a real deploy to measure.
2. **Convex Auth sign-in and cookies on Workers.** Not tested end to end. The redirect path works. The `/api/auth` proxy and cookie-setting path is unverified.
3. **`middleware.ts` is deprecated in Next 16.** It works today. Migrating to `proxy.ts` would move onto OpenNext's *experimental* Node Middleware support.
4. **Convex Auth version gap.** The repo is on `^0.0.94` and the upstream latest is 2.x. There is no documented Next 16 or Workers support statement either way.
5. **Vercel-only packages.** `@vercel/analytics` and `@vercel/speed-insights` in `app/layout.tsx` depend on Vercel's `/_vercel/*` endpoints. Expect them to stop reporting off Vercel. This was not tested.
6. **Some OpenNext docs are stale** on size limits, so cross-check them against Cloudflare's own pages.

## Options (no decision made)

| Option | Upside | Downside |
|---|---|---|
| OpenNext on **Workers Free**, as-is | $0, and no code changes needed to build | CPU limit unproven. 100k requests/day cap. |
| OpenNext on Free, after making most routes static | Pages cost no Worker CPU or quota | Code change to how auth state reaches the server |
| OpenNext on **Workers Paid** | No 10 ms limit, and quotas aren't a concern | $5/month minimum |
| Image: `unoptimized` for the avatar | Simplest, and $0 | Original-size avatars |
| Image: `IMAGES` binding | Keeps optimization | 5,000 unique transforms/month on Free, then error 9422 |
