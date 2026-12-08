# Schedule upload state migration

Issue #111 moved a user's schedule upload from six optional fields on `users` to one `schedule` field. Documents written by earlier releases still have the old fields, and Convex refuses a schema that drops a field stored documents still have, so the change ships in two releases.

| Old field | Becomes |
| --- | --- |
| `scheduleFileId`, `scheduleFilename`, `classSchedule` | `schedule.current` (`fileId`, `filename`, `classes`) |
| `pendingScheduleFileId`, `pendingScheduleFilename` | `schedule.upload` with `kind: "parsing"` |
| `scheduleUploadError` | `schedule.upload` with `kind: "rejected"` |

## Release 1: add `schedule`, keep the old fields

The old fields stay in the schema, and the app reads and writes only `schedule`. Until the migration reaches a user, that user appears to have no schedule, so run it immediately after the Convex deploy. The deploy workflow deploys Convex and then Vercel in one job, so start the migration as soon as it finishes; the gap is however long that takes you.

1. Merge the release PR. `deploy.yml` deploys Convex (and then Vercel).
2. Right after the Convex step succeeds, dry run it against production and read the output:

   ```sh
   bunx convex run --prod schedule/migrate:migrateScheduleState '{"dryRun": true}'
   ```

   `migrated` is how many users would change. `needsManualFix` lists users the new shape cannot hold, namely a schedule file without classes or classes without a file. They are left untouched and the migration never deletes a file.

3. Run it for real:

   ```sh
   bunx convex run --prod schedule/migrate:migrateScheduleState
   ```

4. Run it a second time. It must report `migrated: 0`. Fix every id in `needsManualFix` by hand (patch `schedule` in the dashboard and clear the old fields, or clear the old fields to drop the schedule), then run it again.

The migration is idempotent and writes one page of 100 users per transaction, so it can be interrupted and re-run. A user whose upload was still being read is read again, because a parse that finished before the migration reached them was ignored.

## Release 2: remove the old fields

Only after step 4 reports `migrated: 0` and an empty `needsManualFix`. In one PR:

- Delete `scheduleFileId`, `scheduleFilename`, `pendingScheduleFileId`, `pendingScheduleFilename`, `scheduleUploadError`, `classSchedule` and the `by_schedule_file_id` and `by_pending_schedule_file_id` indexes from `convex/schema.ts`.
- Delete the two legacy lookups in `convex/fileOwnership.ts`, the legacy field removal in `getCurrentUser`, and `convex/schedule/migrate.ts`.
- Delete this file.

If `convex deploy` fails schema validation, a document still has an old field; run the migration again and read `needsManualFix`.
