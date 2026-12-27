# Welcome to your Convex + Next.js + Convex Auth app

This is a [Convex](https://convex.dev/) project created with [`npm create convex`](https://www.npmjs.com/package/create-convex).

After the initial setup (<2 minutes) you'll have a working full-stack app using:

- Convex as your backend (database, server logic)
- [React](https://react.dev/) as your frontend (web page interactivity)
- [Next.js](https://nextjs.org/) for optimized web hosting and page routing
- [Tailwind](https://tailwindcss.com/) for building great looking accessible UI
- [Convex Auth](https://labs.convex.dev/auth) for authentication

## Get started

If you just cloned this codebase and didn't use `npm create convex`, run:

```
npm install
npm run dev
```

To run the frontend as the Cloudflare Worker it deploys as (built with [OpenNext](https://opennext.js.org/cloudflare) and served by `wrangler dev`), run `bun run preview` with `NEXT_PUBLIC_CONVEX_URL` set, e.g. in `.env.local`. `npm run dev` stays the everyday dev server.

Production runs on Cloudflare Workers at [nc-staffer.com](https://nc-staffer.com), with Convex as the backend. Releases, PR previews and the setup they need are in [docs/releases.md](docs/releases.md).

If you're reading this README on GitHub and want to use this template, run:

```
npm create convex@latest -- -t nextjs-convexauth
```

## Learn more

To learn more about developing your project with Convex, check out:

- The [Tour of Convex](https://docs.convex.dev/get-started) for a thorough introduction to Convex principles.
- The rest of [Convex docs](https://docs.convex.dev/) to learn about all Convex features.
- [Stack](https://stack.convex.dev/) for in-depth articles on advanced topics.
- [Convex Auth docs](https://labs.convex.dev/auth) for documentation on the Convex Auth library.

## Configuring other authentication methods

To configure different authentication methods, see [Configuration](https://labs.convex.dev/auth/config) in the Convex Auth docs.

## Join the community

Join thousands of developers building full-stack apps with Convex:

- Join the [Convex Discord community](https://convex.dev/community) to get help in real-time.
- Follow [Convex on GitHub](https://github.com/get-convex/), star and contribute to the open-source implementation of Convex.

# Browser tests

Playwright specs live in `e2e/` and drive the app against a throwaway local Convex backend, signing in through the real "Sign in with Google" button against a mock Google issuer (see [ADR 0004](docs/adr/0004-browser-tests-sign-in-against-a-mock-google-issuer.md)). `bun run test` never runs them.

One-time setup:

```
bunx playwright install --only-shell chromium
```

Run the browser tests with one command:

```
bun run test:e2e:local
```

It waits for any browser test run already going on this machine, from any checkout, to finish, so two runs never compete for memory. It then starts an anonymous local Convex backend (log in `/tmp/staffer-e2e-convex.log`), configures it with `scripts/setup-e2e-convex-env.ts` (which sets `E2E_TEST`, `E2E_GOOGLE_ISSUER`, `SITE_URL` and a fresh Convex Auth key pair, and refuses any deployment that is not `local:` or `anonymous:`), and runs Playwright, which builds the app and serves it on port 3100 (`next build`, then `next start`) and the mock issuer on port 8765 (`bun e2e/mock-google-issuer.ts`). When it exits, even when interrupted, it stops the backend and everything it started. It refuses to start if something is already serving port 3100 or 8765, because Playwright would reuse that server and test another checkout's code. Arguments pass through to Playwright: `bun run test:e2e:local e2e/signed-in.spec.ts`. Locally Playwright uses 2 workers.

`bun run test:e2e` is the bare Playwright command, for when you run the backend yourself (CI does). It reuses an app already serving port 3100, so to keep hot reload while you write a spec, start the app with `bun run dev:e2e` first.

Every spec runs in the `phone` project (375px wide, touch); specs named `*.desktop.spec.ts` also run in the `desktop` project (the student signup and admin approval flows do). `expectMobileBasics(page)` in `e2e/fixtures.ts` checks for no horizontal scroll, no serious or critical axe violations and no interactive element under 44x44. Known violations go in its `KNOWN_VIOLATIONS` list, one entry per rule and element, each with a reason.

A spec that needs a signed-in person takes the `signIn` fixture: `const { page } = await signIn("student")` (or `"eventManager"`, `"admin"`). It seeds an access grant for a fresh `e2e-*@example.com` account through the local Convex HTTP API, signs in through the button and the mock issuer's account picker in its own browser context, and purges the account and everything it owns after the test. A spec arranges its own data with `seedEvent`, `seedSemester` and `seedStaffSchedule` from `e2e/convex.ts`, and the purge removes it with the account. The helpers are internal Convex functions in `convex/e2e.ts` that refuse unless `E2E_TEST=1`. Elements a role or label can't find use the typed ids in `lib/test-ids.ts`. Never set `E2E_TEST` or `E2E_GOOGLE_ISSUER` on a preview or production deployment.

The CI `e2e` job needs no secrets. It does the same against an anonymous backend, serves the OpenNext build under Wrangler's local runtime, and uploads the Playwright report, traces and Convex log when it fails.

# Access control

Access is stored in Convex as access grants. There is no email whitelist in environment variables.

## How it works

- Only @bu.edu emails can sign in.
- An admin approves an email on the People tab. The grant is "awaiting sign-in" until the person first signs in, which links it to their account.
- A grant is a student, an administrator, or revoked. Only an active student can also be an event manager.
- A student's calendar feed token is created when their grant becomes active and they have signed in, and removed when they are revoked or become an administrator. Regenerating it from Student Settings replaces it.
- People without a grant, and revoked people, are redirected to /unauthorized.
- Calendar feed format rules: [docs/calendar-feed.md](docs/calendar-feed.md).
- Previews get one-click demo accounts (admin, student, event manager) instead of seeded Google accounts: see [Demo accounts on previews](docs/releases.md#demo-accounts-on-previews).
- To bootstrap production, or a deployment without demo accounts, insert the first administrator's grant from the Convex dashboard (`accessGrants`: `email`, `status: "ACTIVE"`, `role: "ADMIN"`). They are linked when they sign in.
