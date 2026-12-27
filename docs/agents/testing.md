# Testing practice

How tests are written in staffer. Read this before adding a test or building a feature test-first.

There are three seams, and a new test goes at exactly one of them. There is no fourth.

## The three seams

| Seam | What it drives | Run with | Catches | Misses |
| --- | --- | --- | --- | --- |
| **A. Convex functions** | Public queries and mutations through `convex-test`, signed in as a real role | `bun run test` | Business rules, permissions, capacity, dates in New York time, lifecycle transitions, error copy | Everything in the browser |
| **B. Screen logic modules** | Plain TypeScript in `lib/`: state, transitions, selectors | `bun run test` | What each screen shows and allows in every state, in milliseconds | Rendering, wiring, gestures, CSS |
| **C. Browser flows** | Playwright against the running app and a throwaway local Convex backend | `e2e/` suite | The real flow end to end on a phone viewport, Back closing sheets, no horizontal scroll, 44px targets, accessibility | Fine-grained rules (leave those to A and B). Slow, so it stays a thin smoke layer |

**Component rendering tests are out.** No React Testing Library, no rendering a component against a fake Convex client. They would duplicate B and C and need that fake client. If you want to test something a component does, either it is a rule (move it into a seam B module) or it is wiring (a seam C flow covers it).

### Which seam does a new test belong at?

Pick the highest seam that can observe the behaviour, then stop.

- It is a rule the server enforces, or something only the server knows (who may do it, how many spots are left, what today is in New York): **A**.
- It is what a screen shows or allows given some state, or what an action does to that state: **B**. If the logic still lives inside a component or hook, extract it into a module first (see [Seam B](#seam-b-screen-logic-modules)).
- It only shows up in a real browser on a phone (layout, navigation, tap targets, accessibility), or it is a whole flow through sign-in: **C**, and only as a smoke test of the flow.

Don't repeat a rule at a higher seam than it needs. A capacity rule is tested through the Convex functions, not again through the browser.

### Prior art

Copy the shape of the closest one.

| Seam | Look at |
| --- | --- |
| A | `tests/events-signups.test.ts`, `tests/staff-schedule.test.ts`, `tests/preview-google-sign-in.test.ts` (runs Convex Auth's real sign-in steps) |
| B | `tests/schedule-grid.test.ts`, `tests/read-only-schedule.test.ts`, and the event dialog module, `lib/event-dialog-mode.ts` with `tests/event-dialog-screen.test.ts` |
| C | `e2e/signed-in.spec.ts`, `e2e/signed-out.spec.ts` and `e2e/fixtures.ts` |

Seam A helpers live in `tests/support/` (`newBackend`, `signIn`, `createEvent`, `rejectionOf`). Reuse them rather than writing a second set.

## The red → green loop

Build a change test-first, one slice at a time:

1. **Red.** Write one failing test at the highest seam that can observe the behaviour. Run it and watch it fail for the reason you expect. A test you never saw fail proves nothing.
2. **Green.** Write the least code that makes it pass. Not the code you think you'll need next.
3. **Refactor** with the test green, then pick the next slice.

A slice is one behaviour a user or role could notice. "A full event cannot confirm another signup" is a slice. "The signup module" is not.

### Anti-patterns

- **Implementation-coupled tests.** A test that asserts on how the code is built (which helper was called, a private field, the shape of an internal call) breaks on a refactor that changes nothing anyone can see. Assert only on what the caller or role can observe: returned data, error messages, later query results, what a selector returns.
- **Tautological tests.** A test that can't fail: it recomputes the expected value the way the code does, asserts a mock returns what you told it to, or checks something the type system already guarantees. If you can't think of a change to the code that would turn the test red, the test isn't one.
- **Tests for what is gone.** A test that a removed label, field or screen is still absent passes forever, whatever the code does. When you remove a feature, delete its tests; don't turn them round.
- **The same rule twice.** Before adding a test, search for one that would already fail if you broke the rule. If there is one, extend it instead.
- **Horizontal slicing.** Writing every test first, then all the code, or building a whole layer (all the server, then all the UI) before any behaviour works end to end. It tests what you imagined instead of what you learned. Do one vertical slice at a time: one test, then the code to pass it, then the next test.

## Rules for every test

### Name tests in domain terms

A test name states a rule in the language of the glossary and the product, so the suite reads as a specification:

- Good: `a full event cannot confirm another signup`, `upcoming events use today's date in New York, not UTC`, `plain students cannot create events`.
- Bad: `test confirm`, `returns error when count >= capacity`, `calls ctx.db.patch`.

### Mock only at system boundaries

Mock what we don't own and can't run in a test: the clock, Google, BU's registrar page, and PDF parsing. Never mock our own modules. The lint rule `anti-slop/no-module-mocking` enforces the second half.

- The clock is pinned with `setSystemTime` (and reset with `setSystemTime()` in `afterEach`), not by stubbing our date helpers.
- Google is faked at the network edge (the token and discovery fetches), so Convex Auth's own sign-in and callback steps still run. See `tests/preview-google-sign-in.test.ts`.
- If a test seems to need a mock of our own code, the seam is wrong. Test at a higher seam, or split pure logic out into a module that needs no mock.

### Expected values are known literals

Write the expected value as a literal you worked out by hand, never by running the same computation the code runs.

Good, a known answer (3:30 UTC on 10 March 2026 is 23:30 the evening before in New York):

```ts
expect(dateInNewYork(new Date("2026-03-10T03:30:00Z"))).toBe("2026-03-09");
```

Bad, because the test and the code can be wrong together:

```ts
expect(dateInNewYork(date)).toBe(formatInTimeZone(date, "America/New_York"));
```

Code has no comments here (`staffer/no-comments`), so if a literal isn't obviously right, name it or the test so it is.

## Seam B: screen logic modules

Each screen's logic lives in one module in `lib/`, named after the screen or domain concept, not the component. A module follows these rules.

- **Purity.** It imports nothing from React or the Convex client. Plain TypeScript in, plain values out. This is what keeps seam B fast, and what lets a test import it without a DOM or a backend.
- **Exports.** The state type, an initial state (a value or a function that builds one), a reducer or one transition function per event, and selectors for what the screen shows and which actions are enabled.
- **Components stay thin.** A component holds state with `useReducer` (or Convex data), renders the selectors, and dispatches the module's events. It decides nothing itself.

Tests for a module set up a state, apply events through the transitions, and assert on the selectors. `lib/event-dialog-mode.ts` is the smallest example.

## Seam C: browser tests

Browser tests are a thin smoke layer: a few real flows, not a place for rules.

- **Locators.** Find elements with `getByRole` and `getByLabel` first, so the test also checks accessibility. Use a test id only where no role or label can identify the element, and take it from the typed list in `lib/` that components import, so removing an id a spec uses fails the type check. No DOM walking (`parent`, `nth` over siblings) and no structural CSS selectors (`div > span.foo`).
- **Mobile basics.** Every smoke flow runs `expectMobileBasics(page)` on the phone project (375px wide, touch). It checks no horizontal scroll, no serious or critical axe violations, and every interactive element at least 44×44. A known violation goes on the allowlist, one entry per rule and element, with a reason; don't weaken the check to get green.
- **Projects.** Every spec runs on the `phone` project. The `desktop` project only runs files named `*.desktop.spec.ts`, so name a spec that way when its flow should also run on desktop (the signup and approval flows do). Call `expectMobileBasics` only on the phone project (`if (test.info().project.name === "phone")`), because its 44px and axe checks are about phone layout. Don't change `playwright.config.ts` to opt a spec in.
- **Independent tests.** Each test creates its own signed-in student, event manager or admin and seeds its own data, so tests run in parallel and don't depend on shared data. Seed with `seedEvent`, `seedSemester` and `seedStaffSchedule` from `e2e/convex.ts`, each naming the signed-in account that owns the data (`seedEvent(admin.email, { title })`). They take the same defaults as the domain builders in `tests/support/convex.ts` (an Open House at Main Hall, 10:00 to 14:00, 2 spots, Spring 2026), except that an event's date is `daysFromToday` (7 by default) in New York, because browser tests run on the real clock. Give an event a unique title so the test finds it among other tests' events. `purgeAccount` removes whatever an account seeded, so seed through its email and nothing leaks.
- **Gestures by coordinate.** Tests that run at the same time share one backend, so the staff list and the Day lanes move when another test's student signs in or is purged. Prefer a locator action (`lane.tap({ position })`), which finds the element again. When a drag needs page coordinates, measure and drag inside `holdLiveUpdates` (`holdableLiveUpdates` in `e2e/flows.ts`), and don't compare a count that covers everyone's data with an exact number.
- **Signing in several people.** Sign them in together, `await Promise.all([signIn("admin"), signIn("student")])`, then seed.
- **Test ids.** The typed list is `lib/test-ids.ts` (`testIds`). A component writes `data-testid={testIds.signupStatus}` and a spec uses `getByTestId(testIds.signupStatus)`. Add an id only where no role or label can identify the element, such as a status badge, or the one of two same-named buttons that is in the list rather than the calendar.
- **Signing in.** Take the `signIn` fixture: `const { page } = await signIn("student")`, `"eventManager"` or `"admin"`. It seeds an access grant for a fresh `e2e-*@example.com` account, then signs in through the real "Sign in with Google" button against the mock issuer (`e2e/mock-google-issuer.ts`), so the real grant matching runs. It purges the account and everything it owns afterwards. Don't sign in any other way, and don't add a helper that skips the grant.
- **Running locally.** Run `bun run test:e2e:local` (Playwright arguments pass through, for example `bun run test:e2e:local e2e/signed-in.spec.ts`). It starts an anonymous Convex backend, configures it, runs Playwright, and stops everything when it exits. Don't start `convex dev`, `next dev` or the mock issuer yourself: servers left running are what fill this machine's memory. It tests a production build, because `next dev` needs about 1 GB more and compiles slowly enough to time tests out. A browser test run still takes about 2.5 GB, so the command holds a machine-wide lock and a second run, from any checkout, waits for the first to finish. The README's "Browser tests" section has the details.
- **Test-only code is guarded.** The `e2e:*` Convex functions (`convex/e2e.ts`) throw unless `E2E_TEST=1`. `E2E_TEST` and `E2E_GOOGLE_ISSUER` are never set on a preview or production ([ADR 0004](../adr/0004-browser-tests-sign-in-against-a-mock-google-issuer.md)). A rule about those guards is a seam A test, not a browser test.

## Unit tests in CI

On pull requests limited to top-level `lib/*.ts` and `tests/*.test.ts` files, CI uses Bun's build metadata to find tests that import a changed module directly or transitively. It runs those files with coverage and labels the summary as partial. The Convex harness loads functions dynamically, so any module used by a Convex entry point triggers the full suite. Unmatched files, other changes, selection errors, release PRs and pushes to main also use the full suite when the unit job runs.

Run `bun run test:coverage` locally for the full report. When a test reads a file outside the import graph, include that file in the unit paths in the CI workflow and keep it out of targeted selection.

## Browser test shards in CI

CI runs the browser tests on six runners. Two full runs fit in the 20 jobs a GitHub Free account can run at once; with eight, they queue. `scripts/e2e-shards.ts` gives each runner a share of the tests by their recorded run time in `e2e/durations.json`, so the runners finish together. Tests in a `describe` block stay on one runner. A test with no recorded time counts as the median, so new tests run without any setup. The planning test checks that every test runs on exactly one runner.

Refresh the durations when a runner regularly finishes well after the others. Each passing CI runner uploads an `e2e-durations-N` artifact. Download them from a full run on `main`, record them, and commit the result:

```sh
gh run download <run-id> --repo chrisgocode/staffer --pattern 'e2e-durations-*' --dir /tmp/e2e-durations
bun scripts/e2e-shards.ts record /tmp/e2e-durations/*/durations.json
```

Record CI durations, not local ones: a local run shares the machine with other work and serves the app differently.
