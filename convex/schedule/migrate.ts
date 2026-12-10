import { type Infer, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation } from "../_generated/server";
import { clearedLegacyScheduleFields, effectiveSchedule } from "./legacy";
import type { scheduleValidator } from "./state";

type Schedule = Infer<typeof scheduleValidator>;

type Plan =
	| { kind: "clean" }
	| { kind: "needs-manual-fix" }
	| { kind: "migrate"; schedule: Schedule | undefined };

/**
 * Decides how one user moves from the legacy schedule fields to `schedule`.
 *
 * The conversion is `effectiveSchedule`, the same state the app already shows
 * the user, so migrating changes nothing they can see. Two kinds of user are
 * left untouched for a person to look at, and nothing is ever deleted:
 *
 * - classes without a file: `schedule` has nowhere to keep them;
 * - legacy fields next to a `schedule`: no release produces this, because
 *   every write to `schedule` also clears the legacy fields.
 */
function planMigration(user: Doc<"users">): Plan {
	const hasLegacyFields = [
		user.scheduleFileId,
		user.scheduleFilename,
		user.pendingScheduleFileId,
		user.pendingScheduleFilename,
		user.scheduleUploadError,
		user.classSchedule,
	].some((field) => field !== undefined);

	if (!hasLegacyFields) return { kind: "clean" };

	if (user.schedule || (user.classSchedule && !user.scheduleFileId)) {
		return { kind: "needs-manual-fix" };
	}

	return { kind: "migrate", schedule: effectiveSchedule(user) };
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
				...clearedLegacyScheduleFields,
			});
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
 * Clean-up for release 2: moves every user still on the six legacy schedule
 * fields onto `schedule`, in batches of one transaction each, so the fields can
 * be dropped from the schema. Nothing depends on it running promptly: the app
 * already reads and writes through `effectiveSchedule`, and any write by a user
 * migrates them. Safe to run again at any time: a user that is already migrated
 * is skipped, so a second run reports `migrated: 0`. With `dryRun`, reports
 * what would change and writes nothing. See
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
