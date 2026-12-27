# NC Staffer

Event signups and shift scheduling for student staff at Boston University's Newbury Center. It runs at [nc-staffer.com](https://nc-staffer.com) and installs to a phone's Home Screen.

| Role | What they can do |
| --- | --- |
| **Student** | Sign up for events, see their weekly shifts, ask for coverage or offer to cover someone else's shift, upload a class schedule and shift preferences, and subscribe to a calendar feed of their work |
| **Event manager** | Everything a student can, plus create and edit events and approve signups |
| **Administrator** | Manage events and signups, draft and publish each semester's staff schedule, approve coverage, and control who has access |

Everyone has an inbox for changes that affect them, with optional push notifications. The words used here and in the code are defined in the [glossary](GLOSSARY.md).

## Stack

- [Next.js](https://nextjs.org/) and [React](https://react.dev/), styled with [Tailwind CSS](https://tailwindcss.com/)
- [Convex](https://docs.convex.dev/) for the database and server functions, with [Convex Auth](https://labs.convex.dev/auth) for Google sign-in
- [Cloudflare Workers](https://developers.cloudflare.com/workers/) for hosting, through [OpenNext](https://opennext.js.org/cloudflare)
- [PostHog](https://posthog.com/) for error tracking and feature usage, in production only

## Get started

You need [Bun](https://bun.sh/) and Node.js 24.

```sh
bun install
bun run dev
```

The first run asks you to set up a Convex development deployment, writes its URL to `.env.local`, and walks you through creating Convex Auth's keys. It then starts the app at [localhost:3000](http://localhost:3000) alongside `convex dev`, which pushes changes in `convex/` as you save.

### Sign in locally

A new deployment has no accounts. The quickest way in is the demo accounts, which need no Google setup:

```sh
bunx convex env set PREVIEW_DEMO_ACCOUNTS true
bunx convex run previewSeed:seedDemoAccounts
```

The landing page then offers one-click sign-in as a demo admin, student or event manager, with a few sample events and a published schedule. Anyone who can reach the deployment can use these accounts, so **never set this variable on production**.

To use Google sign-in instead, create a Google OAuth client whose redirect URI is `https://<deployment>.convex.site/api/auth/callback/google`, set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` with `bunx convex env set`, and [add the first administrator](#access-control).

Push notifications and the holiday upload need their own Convex variables, listed in [docs/releases.md](docs/releases.md#setup). The rest of the app works without them.

## Commands

| Command | What it does |
| --- | --- |
| `bun run dev` | Run the app and Convex with hot reload |
| `bun run lint --fix` | Lint, and fix what can be fixed automatically |
| `bun run test` | Run the unit and Convex function tests |
| `bun run test:coverage` | Run the same tests with a coverage report |
| `bun run test:e2e:local` | Run the [browser tests](#browser-tests) |
| `bun run codegen` | Regenerate `convex/_generated` after adding, renaming or removing a file in `convex/` |
| `bun run preview` | Build and serve the app as the Cloudflare Worker it deploys as. Needs `NEXT_PUBLIC_CONVEX_URL`, for example in `.env.local` |

## Project layout

| Path | What's there |
| --- | --- |
| `app/` | Next.js routes: `/student`, `/admin` and the sign-in page |
| `components/`, `hooks/` | UI and React hooks |
| `lib/` | Screen logic and shared rules, in plain TypeScript |
| `convex/` | Database schema, server functions, HTTP routes and the calendar feed |
| `proxy.ts` | Redirects people away from pages their role can't open |
| `tests/`, `e2e/` | Unit and Convex function tests, and Playwright browser tests |
| `holiday-scraper/` | A separate Worker that uploads BU's semesters and holidays every week ([README](holiday-scraper/README.md)) |
| `lint/` | Custom lint rules |
| `evals/` | Tests of how well coding agents follow this repo's rules ([README](evals/README.md)) |
| `docs/` | Guides and [decision records](docs/adr/) |

## Access control

Access is stored in Convex as access grants, matched to a person by their Google account's email. There is no email whitelist in environment variables.

- The app asks people to use their @bu.edu account, but the grant is what lets them in. Anyone without one, or whose grant is revoked, is sent to `/unauthorized`.
- An administrator approves an email on the People tab. The grant is "awaiting sign-in" until the person first signs in, which links it to their account.
- A grant is a student, an administrator, or revoked. Only an active student can also be an event manager.
- A student's calendar feed token is created when their grant is active and they have signed in, and removed when they are revoked or become an administrator. They can replace it from the Me tab.

To add the first administrator to production, or to any deployment without demo accounts, insert a row in `accessGrants` from the Convex dashboard with `email` (lowercase), `status: "ACTIVE"` and `role: "ADMIN"`. It is linked when they sign in.

## Browser tests

Playwright specs in `e2e/` run against a throwaway local Convex backend and sign in through the real Google button, using a mock Google issuer ([ADR 0004](docs/adr/0004-browser-tests-sign-in-against-a-mock-google-issuer.md)). They need no accounts or secrets.

```sh
bunx playwright install --only-shell chromium   # once
bun run test:e2e:local
bun run test:e2e:local e2e/signed-in.spec.ts    # arguments pass through to Playwright
```

The command starts the backend, builds and serves the app, runs the tests, then stops everything it started, even when interrupted.

- **It waits its turn.** Only one run happens at a time on a machine, across all checkouts, because each takes about 2.5 GB of memory.
- **It needs ports 3100 and 8765 free.** It refuses to start otherwise, because Playwright would test whatever is already running there.
- **The Convex log** is `/tmp/staffer-e2e-convex.log`.

`bun run test:e2e` is Playwright alone, for when you run the backend yourself, as CI does. Outside CI it reuses an app already on port 3100, so start `bun run dev:e2e` first to keep hot reload while writing a spec.

Never set `E2E_TEST` or `E2E_GOOGLE_ISSUER` on a preview or production deployment. How to write specs, and what belongs in one, is in the [testing guide](docs/agents/testing.md).

## Contributing

PR titles are Conventional Commits with a scope, such as `fix(signup): keep the note after an error`, because release-please builds the changelog from them. Changes to the UI need before and after screenshots in the PR. [AGENTS.md](AGENTS.md) has the full conventions, for people as well as coding agents.

Merging to `main` doesn't deploy the app: merging the open release PR does, after approval. Add the `preview` label to a PR to deploy it to its own URL and backend.

## More documentation

- [Releases, rollbacks, previews and their setup](docs/releases.md)
- [Testing guide](docs/agents/testing.md)
- [Calendar feed format](docs/calendar-feed.md)
- [Changelog](CHANGELOG.md)
