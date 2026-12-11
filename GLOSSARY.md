# Glossary

The words this codebase and its product use. Name things in code, tests and the UI with these terms.

## Staff schedule

**Staff schedule**
The weekly pattern of shifts for one semester. It repeats all semester; there is no week-by-week schedule.

**Shift**
One student working one weekday between a start and an end time, inside a staff schedule.

**Draft**
An unpublished staff schedule that an admin is editing. Students never see it. A semester has at most one draft, shared by every admin, and it is saved on the server as whole snapshots (the last save wins).

**Published schedule**
The staff schedule students see for a semester. A semester has at most one.

**Superseded schedule**
A published schedule that a newer publish replaced. It keeps its shifts and is never shown to students again.

**Publish**
Turn the draft into the semester's published schedule and supersede the old published schedule, in one step.

**Discard**
Throw the draft away. The published schedule is untouched.

**Unpublished changes**
The shifts added, changed or removed in the draft compared with the published schedule. A moved or resized shift is one change, not an add plus a remove.

## Lifecycle

```
              first save             publish
(nothing) ────────────────▶ DRAFT ─────────────▶ PUBLISHED ──── next publish ───▶ SUPERSEDED
                              │
                              └── discard ──▶ (gone)
```
