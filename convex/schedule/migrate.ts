import { type Infer, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation } from "../_generated/server";
import type { scheduleValidator } from "./state";

type Schedule = Infer<typeof scheduleValidator>;

type Plan =
	| { kind: "clean" }
	| { kind: "needs-manual-fix" }
	| {
			kind: "migrate";
			schedule: Schedule | undefined;
			parseFileId: Id<"_storage"> | undefined;
	  };

/**
 * Decides how one user moves from the legacy schedule fields to `schedule`.
 *
 * A user who already has `schedule` acted after the new code deployed, so
 * their `upload` wins and only a missing `current` is filled from the legacy
 * fields. A file without classes, or classes without a file, is not a state
 * `schedule` can hold; such users are left untouched for a person to look at.
 */
function planMigration(user: Doc<"users">): Plan {
	const {
		scheduleFileId,
		scheduleFilename,
		pendingScheduleFileId,
		pendingScheduleFilename,
		scheduleUploadError,
		classSchedule,
		schedule,
	} = user;

	const hasLegacyFields = [
		scheduleFileId,
		scheduleFilename,
		pendingScheduleFileId,
		pendingScheduleFilename,
		scheduleUploadError,
		classSchedule,
	].some((field) => field !== undefined);

	if (!hasLegacyFields) return { kind: "clean" };

	if ((scheduleFileId === undefined) !== (classSchedule === undefined)) {
		return { kind: "needs-manual-fix" };
	}

	const legacyCurrent =
		scheduleFileId !== undefined && classSchedule !== undefined
			? { fileId: scheduleFileId, filename: scheduleFilename, classes: classSchedule }
			: undefined;

	let legacyUpload: Schedule["upload"];

	if (pendingScheduleFileId !== undefined) {
		legacyUpload = {
			kind: "parsing",
			fileId: pendingScheduleFileId,
			filename: pendingScheduleFilename,
		};
	} else if (scheduleUploadError !== undefined) {
		legacyUpload = { kind: "rejected", message: scheduleUploadError };
	}

	const current = schedule?.current ?? legacyCurrent;
	const upload = schedule ? schedule.upload : legacyUpload;

	return {
		kind: "migrate",
		schedule: current || upload ? { current, upload } : undefined,
		// A parse job that finished before the migration reached this user was
		// ignored, because `schedule` did not exist yet. Parse again.
		parseFileId:
			!schedule && legacyUpload?.kind === "parsing" ? legacyUpload.fileId : undefined,
	};
}

/** Migrates one page of users; see `migrateScheduleState`. */
export const migrateScheduleBatch = internalMutation({
	args: {
		cursor: v.union(v.string(), v.null()),
		batchSize: v.number(),
		dryRun: v.boolean(),
	},
	returns: v.object({
		continueCursor: v.string(),
		isDone: v.boolean(),
		scanned: v.number(),
		migrated: v.number(),
		needsManualFix: v.array(v.id("users")),
	}),
	handler: async (ctx, args) => {
		const page = await ctx.db
			.query("users")
			.paginate({ cursor: args.cursor, numItems: args.batchSize });

		let migrated = 0;
		const needsManualFix: Id<"users">[] = [];

		for (const user of page.page) {
			const plan = planMigration(user);

			if (plan.kind === "needs-manual-fix") needsManualFix.push(user._id);

			if (plan.kind !== "migrate") continue;

			migrated += 1;

			if (args.dryRun) continue;

			await ctx.db.patch("users", user._id, {
				schedule: plan.schedule,
				scheduleFileId: undefined,
				scheduleFilename: undefined,
				pendingScheduleFileId: undefined,
				pendingScheduleFilename: undefined,
				scheduleUploadError: undefined,
				classSchedule: undefined,
			});

			if (plan.parseFileId) {
				await ctx.scheduler.runAfter(0, internal.schedule.parse.parseSchedulePDF, {
					userId: user._id,
					storageId: plan.parseFileId,
				});
			}
		}

		return {
			continueCursor: page.continueCursor,
			isDone: page.isDone,
			scanned: page.page.length,
			migrated,
			needsManualFix,
		};
	},
});

/**
 * Moves every user from the six legacy schedule fields onto `schedule`, in
 * batches of one transaction each. Safe to run again at any time: a user that
 * is already migrated is skipped, so a second run reports `migrated: 0`.
 * With `dryRun`, reports what would change and writes nothing.
 *
 * Run it right after the deploy that adds `schedule`. Until it reaches a user,
 * that user appears to have no schedule. See
 * docs/migrations/schedule-upload-state.md.
 */
export const migrateScheduleState = internalAction({
	args: {
		dryRun: v.optional(v.boolean()),
		batchSize: v.optional(v.number()),
	},
	returns: v.object({
		dryRun: v.boolean(),
		scanned: v.number(),
		migrated: v.number(),
		needsManualFix: v.array(v.id("users")),
	}),
	handler: async (ctx, args) => {
		const dryRun = args.dryRun ?? false;
		const batchSize = args.batchSize ?? 100;
		let cursor: string | null = null;
		let scanned = 0;
		let migrated = 0;
		const needsManualFix: Id<"users">[] = [];

		for (;;) {
			const batch: {
				continueCursor: string;
				isDone: boolean;
				scanned: number;
				migrated: number;
				needsManualFix: Id<"users">[];
			} = await ctx.runMutation(internal.schedule.migrate.migrateScheduleBatch, {
				cursor,
				batchSize,
				dryRun,
			});

			scanned += batch.scanned;
			migrated += batch.migrated;
			needsManualFix.push(...batch.needsManualFix);
			console.info(
				`Schedule migration: scanned ${scanned} users, migrated ${migrated}${dryRun ? " (dry run)" : ""}`,
			);

			if (batch.isDone) break;

			cursor = batch.continueCursor;
		}

		return { dryRun, scanned, migrated, needsManualFix };
	},
});
