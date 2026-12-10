# Past events lock signups for students, not for managers

Once an event's date has passed in New York, a student can no longer sign up, edit their slots or cancel (`assertStudentsCanStillChangeSignups` in `convex/signups.ts`). Event managers can still confirm, unconfirm and remove signups afterwards.

- **Why students are locked:** the roster after the event is the attendance record; a student changing it afterwards would rewrite who worked.
- **Why managers are not:** they correct that record after the fact, such as confirming someone who worked but was never confirmed.
- **New York, not UTC:** events are dated in New York and the server clock is UTC, so "past" uses `dateInNewYork()`. An event dated today stays upcoming until New York's date moves on.

## Consequences

A signup whose event was deleted can still be cancelled: there is no event left to protect.
