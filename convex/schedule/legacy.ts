import type { Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { scheduleValidator } from "./state";

type Schedule = Infer<typeof scheduleValidator>;

/**
 * Patch fragment that removes the six legacy schedule fields. Every write to
 * `schedule` includes it, so any write moves the user off the legacy fields.
 */
export const clearedLegacyScheduleFields = {
	scheduleFileId: undefined,
	scheduleFilename: undefined,
	classSchedule: undefined,
	pendingScheduleFileId: undefined,
	pendingScheduleFilename: undefined,
	scheduleUploadError: undefined,
};

/**
 * A user's schedule state as the app should see it: `schedule` if the user has
 * one, otherwise the state built from the legacy fields the migration has not
 * cleared yet. Every read, and the starting point of every transition in
 * `./upload.ts`, goes through this, so a user behaves the same before and after
 * `internal.schedule.migrate.migrateScheduleState` reaches them.
 *
 * Two legacy shapes `schedule` cannot hold exactly:
 *
 * - A file without classes becomes a `current` with no classes: the file can
 *   still be viewed and deleted and blocks nothing, as it did before.
 * - Classes without a file have no `current` to live in, so they are ignored
 *   here and dropped by the user's next write. No release stored this shape;
 *   it can only come from a hand edit. The migration reports such users and
 *   leaves them alone rather than discarding the classes.
 */
export function effectiveSchedule(user: Doc<"users">): Schedule | undefined {
	if (user.schedule) return user.schedule;

	const current = user.scheduleFileId
		? {
				fileId: user.scheduleFileId,
				filename: user.scheduleFilename,
				classes: user.classSchedule ?? [],
			}
		: undefined;

	let upload: Schedule["upload"];

	if (user.pendingScheduleFileId) {
		upload = {
			kind: "parsing",
			fileId: user.pendingScheduleFileId,
			filename: user.pendingScheduleFilename,
		};
	} else if (user.scheduleUploadError !== undefined) {
		upload = { kind: "rejected", message: user.scheduleUploadError };
	}

	return current || upload ? { current, upload } : undefined;
}
