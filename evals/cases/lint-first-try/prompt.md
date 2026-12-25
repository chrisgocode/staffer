Add `lib/roster-import.ts` with `parseRosterRows(input)`. `input` is whatever `JSON.parse` returned for a roster file an admin uploaded, so its shape is not known yet. A good file is an array of rows with `email` (string), `day` (0 to 6), `start` and `end` ("HH:MM", end after start). Return the valid rows, with emails trimmed and lowercased, and for every bad row its index and one sentence that says what is wrong. A file that is not an array gives no rows and one problem.

Cover it with tests in `tests/roster-import.test.ts`. Finish with lint and those tests passing. Don't commit.
