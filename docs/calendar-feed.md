# Calendar feed

`GET /calendar/<token>.ics` (`convex/http.ts`, built by `convex/icsFeed.ts`) serves a student's confirmed event signups and weekly shifts as an RFC 5545 calendar. Calendar clients are strict and inconsistent, so the feed follows these rules:

- **`UNTIL` is a UTC date-time.** With a `TZID` on `DTSTART`, RFC 5545 requires it. A bare date reads as midnight in some clients, which drops the last day's shift, so `UNTIL` is the last second of the semester's final day in New York, converted to UTC.
- **Every line break in text is escaped.** CRLF, CR and LF in a title, location or description all become `\n`. A raw CR starts a new property line in many clients, which would let event text inject properties.
- **`DTSTAMP` is UTC.** Event signups use the event's `updatedAt`; shifts use the time of the request.
- **Lines fold at 75 octets,** continuing after CRLF and a space, and never inside a UTF-8 sequence.
- **Holidays become `EXDATE`s** on the weekly shift for every closure, recess day or substitution day on that shift's weekday within its semester. A substitution day (one that follows the Monday class schedule) also gets a one-off event for each Monday shift in that semester.
- **A stale or unknown token gets an empty calendar,** not an error, so a client subscribed to a regenerated URL stops showing shifts instead of failing.
