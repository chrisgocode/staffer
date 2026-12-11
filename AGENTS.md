# AGENTS.md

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

Store PNGs on a dedicated `pr-media/issue-<number>` branch, following PR #207. Embed the images in labeled tables under Evidence. Inspect the captures, verify the image URLs and read back the PR body before handing it over. Refresh screenshots when the UI changes. Test results supplement screenshots. If capture or publication fails, report the blocker and keep the PR pending until the evidence is available.
