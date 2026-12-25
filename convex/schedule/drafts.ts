import { notify } from "../inbox";
import { ConvexError, v } from "convex/values";
import { introducedShifts } from "../../lib/schedule-draft";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { getActiveIdentity, requireAdmin } from "../permissions";
import {
	assertAssignableShifts,
	listScheduleShifts,
	shiftInputValidator,
	shiftValidator,
} from "./shifts";
import {
	effectiveStatus,
	findScheduleWithStatus,
	schedulesOfSemester,
} from "./status";
import { recordFeatureUse } from "../analytics";

type ShiftInput = typeof shiftInputValidator.type;

function shiftKey(shift: ShiftInput) {
	return `${shift.userId}-${shift.dayOfWeek}-${shift.startTime}-${shift.endTime}`;
}

async function shiftsOf(ctx: QueryCtx, schedule: Doc<"staffSchedules"> | undefined) {
	return schedule ? await listScheduleShifts(ctx, schedule._id, false) : [];
}

async function replaceShifts(
	ctx: MutationCtx,
	scheduleId: Id<"staffSchedules">,
	stored: Array<ShiftInput & { _id: Id<"staffShifts"> }>,
	snapshot: ShiftInput[],
) {
	const unmatched = new Map<string, typeof stored>();

	for (const shift of stored) {
		unmatched.set(shiftKey(shift), [...(unmatched.get(shiftKey(shift)) ?? []), shift]);
	}

	const added: ShiftInput[] = [];

	for (const shift of snapshot) {
		const match = unmatched.get(shiftKey(shift))?.pop();

		if (!match) added.push(shift);
	}

	const leftovers = [...unmatched.values()].flat();

	await Promise.all(leftovers.map((shift) => ctx.db.delete("staffShifts", shift._id)));

	for (const shift of added) {
		await ctx.db.insert("staffShifts", {
			scheduleId,
			userId: shift.userId,
			dayOfWeek: shift.dayOfWeek,
			startTime: shift.startTime,
			endTime: shift.endTime,
		});
	}
}

export const getScheduleDraft = query({
	args: { semester: v.string() },
	returns: v.union(
		v.object({
			_id: v.id("staffSchedules"),
			semester: v.string(),
			updatedAt: v.number(),
			updatedBy: v.id("users"),
			updatedByName: v.string(),
			shifts: v.array(shiftValidator),
		}),
		v.null(),
	),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity || identity.access.role !== "ADMIN") return null;

		const draft = await findScheduleWithStatus(ctx, args.semester, "DRAFT");

		if (!draft) return null;

		const updatedBy = draft.updatedBy ?? draft.createdBy;
		const editor = await ctx.db.get("users", updatedBy);

		return {
			_id: draft._id,
			semester: draft.semester,
			updatedAt: draft.updatedAt ?? draft.createdAt,
			updatedBy,
			updatedByName: editor?.name ?? "Unknown",
			shifts: await listScheduleShifts(ctx, draft._id),
		};
	},
});

export const saveScheduleDraft = mutation({
	args: { semester: v.string(), shifts: v.array(shiftInputValidator) },
	returns: v.id("staffSchedules"),
	handler: async (ctx, args) => {
		const { user: admin } = await requireAdmin(ctx);

		const schedules = await schedulesOfSemester(ctx, args.semester);
		const draft = schedules.find((schedule) => effectiveStatus(schedule) === "DRAFT");
		const published = schedules.find((schedule) => effectiveStatus(schedule) === "PUBLISHED");
		const draftShifts = await shiftsOf(ctx, draft);

		await assertAssignableShifts(
			ctx,
			args.semester,
			introducedShifts(args.shifts, {
				draft: draftShifts,
				published: await shiftsOf(ctx, published),
			}),
		);

		const now = Date.now();

		const scheduleId =
			draft?._id ??
			(await ctx.db.insert("staffSchedules", {
				semester: args.semester,
				createdAt: now,
				createdBy: admin._id,
				status: "DRAFT",
			}));

		if (!draft) await recordFeatureUse(ctx, admin._id, "staff_schedule_draft_started", { semester: args.semester });

		await ctx.db.patch("staffSchedules", scheduleId, {
			updatedAt: now,
			updatedBy: admin._id,
		});
		await replaceShifts(ctx, scheduleId, draftShifts, args.shifts);

		return scheduleId;
	},
});

async function carryCoverage(
	ctx: MutationCtx,
	previousId: Id<"staffSchedules">,
	scheduleId: Id<"staffSchedules">,
	replacements: Map<string, Id<"staffShifts">>,
) {
	const requests = await ctx.db.query("coverageRequests")
		.withIndex("by_schedule", (q) => q.eq("scheduleId", previousId))
		.collect();

	for (const request of requests) {
		if (request.status === "CANCELLED") continue;

		const previous = await ctx.db.get("staffShifts", request.shiftId);
		const shiftId = previous && replacements.get(shiftKey(previous));

		if (shiftId) await ctx.db.patch("coverageRequests", request._id, { scheduleId, shiftId });
	}
}

export const publishScheduleDraft = mutation({
	args: { semester: v.string() },
	returns: v.id("staffSchedules"),
	handler: async (ctx, args) => {
		const { user: admin } = await requireAdmin(ctx);
		const schedules = await schedulesOfSemester(ctx, args.semester);
		const draft = schedules.find((schedule) => effectiveStatus(schedule) === "DRAFT");

		if (!draft) {
			throw new ConvexError("There is no draft to publish for this semester");
		}

		const shifts = await listScheduleShifts(ctx, draft._id, false);
		await assertAssignableShifts(ctx, args.semester, shifts);

		const replacements = new Map(shifts.map((shift) => [shiftKey(shift), shift._id]));

		for (const schedule of schedules) {
			if (effectiveStatus(schedule) === "PUBLISHED") {
				await carryCoverage(ctx, schedule._id, draft._id, replacements);
				await ctx.db.patch("staffSchedules", schedule._id, {
					status: "SUPERSEDED",
					isActive: undefined,
				});
			}
		}

		await ctx.db.patch("staffSchedules", draft._id, {
			status: "PUBLISHED",
			createdAt: Date.now(),
			createdBy: admin._id,
		});

		await recordFeatureUse(ctx, admin._id, "staff_schedule_published", { semester: args.semester, shift_count: shifts.length });
		await notify(ctx, shifts.map((shift) => shift.userId), {
			kind: "schedulePublished",
			subject: args.semester,
			title: "Schedule published",
			body: `Your ${args.semester} shifts are ready.`,
			url: "/student/schedule",
		});

		return draft._id;
	},
});

export const discardScheduleDraft = mutation({
	args: { semester: v.string() },
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user: admin } = await requireAdmin(ctx);

		const draft = await findScheduleWithStatus(ctx, args.semester, "DRAFT");

		if (!draft) return null;

		await replaceShifts(ctx, draft._id, await shiftsOf(ctx, draft), []);
		await ctx.db.delete("staffSchedules", draft._id);
		await recordFeatureUse(ctx, admin._id, "staff_schedule_draft_discarded", { semester: args.semester });

		return null;
	},
});
