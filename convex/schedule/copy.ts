import { ConvexError, v } from "convex/values";
import type { QueryCtx } from "../_generated/server";
import { mutation, query } from "../_generated/server";
import { requireAdmin } from "../permissions";
import { writeDraft } from "./drafts";
import { listScheduleShifts, semesterDates, shiftProblem } from "./shifts";
import { findScheduleWithStatus } from "./status";

const copyArgs = { fromSemester: v.string(), toSemester: v.string() };

const copiedShift = {
	userId: v.id("users"),
	userName: v.string(),
	dayOfWeek: v.number(),
	startTime: v.string(),
	endTime: v.string(),
};

async function planCopy(ctx: QueryCtx, fromSemester: string, toSemester: string) {
	const source = await findScheduleWithStatus(ctx, fromSemester, "PUBLISHED");

	if (!source) return null;

	const dates = await semesterDates(ctx, toSemester);

	const shifts = (await listScheduleShifts(ctx, source._id)).toSorted(
		(a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime),
	);

	const checked = await Promise.all(
		shifts.map(async ({ _id, ...shift }) => ({
			...shift,
			reason: (await shiftProblem(ctx, dates, shift)).problem,
		})),
	);

	return {
		kept: checked.flatMap(({ reason, ...shift }) => (reason ? [] : [shift])),
		skipped: checked.flatMap(({ reason, ...shift }) => (reason ? [{ ...shift, reason }] : [])),
	};
}

export const previewCopyFromSemester = query({
	args: copyArgs,
	returns: v.union(
		v.null(),
		v.object({
			kept: v.array(v.object(copiedShift)),
			skipped: v.array(
				v.object({
					...copiedShift,
					reason: v.union(
						v.literal("Has class then"),
						v.literal("No longer an active student"),
					),
				}),
			),
		}),
	),
	handler: async (ctx, args) => {
		await requireAdmin(ctx);

		return await planCopy(ctx, args.fromSemester, args.toSemester);
	},
});

export const copyFromSemester = mutation({
	args: copyArgs,
	returns: v.object({ copied: v.number(), skipped: v.number() }),
	handler: async (ctx, args) => {
		const { user: admin } = await requireAdmin(ctx);
		const plan = await planCopy(ctx, args.fromSemester, args.toSemester);

		if (!plan) {
			throw new ConvexError(`${args.fromSemester} has no published schedule to copy`);
		}

		const { kept, skipped } = plan;
		await writeDraft(
			ctx,
			args.toSemester,
			admin._id,
			kept.map(({ userId, dayOfWeek, startTime, endTime }) => ({
				userId,
				dayOfWeek,
				startTime,
				endTime,
			})),
		);

		return { copied: kept.length, skipped: skipped.length };
	},
});
