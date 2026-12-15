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

## Coverage

**Coverage request**
A student asking someone else to work one date of their weekly shift. It is open until the student withdraws it or an admin approves an offer. It goes stale if the schedule is republished and that shift changes or disappears.

**Offer**
Another student volunteering to cover a coverage request. They must be free then: no class and no confirmed work at that time. Preferred time off doesn't block an offer.

**Covered shift**
A shift date whose coverage an admin approved. Everywhere shifts are shown for that date, the volunteer works it instead of the original student. The weekly schedule itself is unchanged.

## Inbox

**Notification**
A short message to one person about something that changed and needs their attention, such as a signup decision, an event that moved, or a published schedule. It links to the place where they can act. It is unread until they open it.

**Inbox**
A person's list of their 50 most recent notifications, newest first. It is the record of what they were told. A push notification only nudges them to open it.

**Retract**
Remove a notification that is no longer true, such as "Signup approved" after the approval is undone, or "Event changed" once the event is cancelled.

## Lifecycle

```
              first save             publish
(nothing) ────────────────▶ DRAFT ─────────────▶ PUBLISHED ──── next publish ───▶ SUPERSEDED
                              │
                              └── discard ──▶ (gone)
```
