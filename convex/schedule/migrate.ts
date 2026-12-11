import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation } from "../_generated/server";

type Plan =
	| { kind: "clean" }
	| { kind: "needs-manual-fix" }
	| { kind: "migrate"; status: "PUBLISHED" | "SUPERSEDED" };

function planMigration(schedule: Doc<"staffSchedules">): Plan {
	if (schedule.status !== undefined) {
		return schedule.isActive === undefined
			? { kind: "clean" }
			: { kind: "needs-manual-fix" };
	}

	if (schedule.isActive === undefined) return { kind: "needs-manual-fix" };

	return {
		kind: "migrate",
		status: schedule.isActive ? "PUBLISHED" : "SUPERSEDED",
	};
}

const batchResult = v.object({
	continueCursor: v.string(),
	isDone: v.boolean(),
	scanned: v.number(),
	migrated: v.number(),
	needsManualFix: v.array(v.id("staffSchedules")),
});

export const migrateScheduleStatusBatch = internalMutation({
	args: {
		cursor: v.union(v.string(), v.null()),
		batchSize: v.number(),
		dryRun: v.boolean(),
	},
	returns: batchResult,
	handler: async (ctx, args) => {
		const page = await ctx.db
			.query("staffSchedules")
			.paginate({ cursor: args.cursor, numItems: args.batchSize });

		let migrated = 0;
		const needsManualFix: Id<"staffSchedules">[] = [];

		for (const schedule of page.page) {
			const plan = planMigration(schedule);

			if (plan.kind === "needs-manual-fix") needsManualFix.push(schedule._id);

			if (plan.kind !== "migrate") continue;

			migrated += 1;

			if (!args.dryRun) {
				await ctx.db.patch("staffSchedules", schedule._id, {
					status: plan.status,
					isActive: undefined,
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

export const migrateScheduleStatus = internalAction({
	args: {
		dryRun: v.optional(v.boolean()),
		batchSize: v.optional(v.number()),
	},
	returns: v.object({
		dryRun: v.boolean(),
		scanned: v.number(),
		migrated: v.number(),
		needsManualFix: v.array(v.id("staffSchedules")),
	}),
	handler: async (ctx, args) => {
		const dryRun = args.dryRun ?? false;
		const batchSize = args.batchSize ?? 100;
		let cursor: string | null = null;
		let scanned = 0;
		let migrated = 0;
		const needsManualFix: Id<"staffSchedules">[] = [];

		for (;;) {
			const batch: {
				continueCursor: string;
				isDone: boolean;
				scanned: number;
				migrated: number;
				needsManualFix: Id<"staffSchedules">[];
			} = await ctx.runMutation(internal.schedule.migrate.migrateScheduleStatusBatch, {
				cursor,
				batchSize,
				dryRun,
			});

			scanned += batch.scanned;
			migrated += batch.migrated;
			needsManualFix.push(...batch.needsManualFix);
			console.info(
				`Schedule status migration: scanned ${scanned}, migrated ${migrated}${dryRun ? " (dry run)" : ""}`,
			);

			if (batch.isDone) break;

			cursor = batch.continueCursor;
		}

		return { dryRun, scanned, migrated, needsManualFix };
	},
});
