# Open spots come from confirmed signups, on the server

An event's `spotsAvailable` is never adjusted by one or sent by a client. Every mutation that changes a signup's status, or an event's `spotsTotal`, ends with `syncOpenSpots` (`convex/eventCapacity.ts`), which rewrites it as `spotsTotal` minus the confirmed (`SCHEDULED`) signups.

- **Why not count up and down:** an increment or decrement missed by one code path drifts forever. Data written before this rule had stale counters that let a cancellation open more spots than the event had.
- **Why not take the client's value:** a count computed in the event form goes stale as soon as a signup is confirmed or cancelled while the form is open.

## Consequences

Lowering `spotsTotal` below the confirmed count is refused (`updateEvent`); remove students first. Confirming a signup that is already confirmed, or editing a confirmed signup back to `PENDING`, can never take or free more than its one spot.
