# Schedule upload state migration

Issue #111 moved a user's schedule upload from six optional fields on `users` to one `schedule` field. Documents written by earlier releases still have the old fields, and Convex refuses a schema that drops a field stored documents still have, so the change ships in two releases.

| Old field | Becomes |
| --- | --- |
| `scheduleFileId`, `scheduleFilename`, `classSchedule` | `schedule.current` (`fileId`, `filename`, `classes`) |
| `pendingScheduleFileId`, `pendingScheduleFilename` | `schedule.upload` with `kind: "parsing"` |
| `scheduleUploadError` | `schedule.upload` with `kind: "rejected"` |

## Release 1: add `schedule`, keep the old fields

The old fields stay in the schema. The app reads and writes through one function, `effectiveSchedule` (`convex/schedule/legacy.ts`): a user's `schedule` if they have one, otherwise the state built from their legacy fields. Every read uses it (`getCurrentUser`, `getScheduleUrl`, the admin staff list and shift conflict checks), and so does the start of each transition (`startUpload`, `finishUpload`, `clearSchedule`). Each transition writes `schedule` and clears all six legacy fields in the same patch, and deletes the files the legacy fields point at. So there is no gap: a user the migration has not reached sees and edits the same schedule as before, and any write they make migrates them.

The migration is therefore clean-up. Nothing is wrong if it runs hours or days after the deploy; it only has to finish before release 2.

Two legacy shapes `schedule` cannot hold exactly:

- A file without classes becomes a `current` with no classes. It can still be viewed and deleted, and blocks nothing, as before.
- Classes without a file have nowhere to live. Until the user writes, the app ignores them (no file to show, no class blocks). No earlier release produced this; it can only come from a hand edit. The user's next upload or delete drops the classes, and the migration reports the user in `needsManualFix` and leaves them untouched instead.

Steps:

1. Merge the release PR. `deploy.yml` deploys Convex (and then Vercel).
2. Take a Convex backup/export. The migration deletes the legacy field values from each document it changes, and a revert does not bring them back.
3. Dry run against production and read the output:

   ```sh
   bunx convex run --prod schedule/migrate:migrateScheduleState '{"dryRun": true}'
   ```

   `migrated` is how many users would change. `needsManualFix` lists users the migration will not touch: classes without a file (above), or legacy fields next to a `schedule`, which no release produces. The migration never deletes a file.

4. Run it for real:

   ```sh
   bunx convex run --prod schedule/migrate:migrateScheduleState
   ```

5. Run it a second time. It must report `migrated: 0`. Fix every id in `needsManualFix` by hand (patch `schedule` in the dashboard and clear the old fields, or clear the old fields to drop the schedule), then run it again.

The migration is idempotent and writes one page of 100 users per transaction, so it can be interrupted and re-run.

## Release 2: remove the old fields

Only after step 4 reports `migrated: 0` and an empty `needsManualFix`. In one PR:

- Delete `scheduleFileId`, `scheduleFilename`, `pendingScheduleFileId`, `pendingScheduleFilename`, `scheduleUploadError`, `classSchedule` and the `by_schedule_file_id` and `by_pending_schedule_file_id` indexes from `convex/schema.ts`.
- Delete the two legacy lookups in `convex/fileOwnership.ts`, the legacy field removal in `getCurrentUser`, `convex/schedule/migrate.ts` and `convex/schedule/legacy.ts` (make the callers read `user.schedule` directly and drop `clearedLegacyScheduleFields` from the transitions).
- Delete this file.

If `convex deploy` fails schema validation, a document still has an old field; run the migration again and read `needsManualFix`.
