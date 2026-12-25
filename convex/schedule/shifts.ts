import { ConvexError, v } from "convex/values";
import {
	doesShiftConflict,
	getClassBlockedRanges,
} from "../../lib/schedule-conflict-utils";
import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { getUserAccess } from "../permissions";

export const shiftInputValidator = v.object({
	userId: v.id("users"),
	dayOfWeek: v.number(),
	startTime: v.string(),
	endTime: v.string(),
});

export const shiftValidator = v.object({
	_id: v.id("staffShifts"),
	userId: v.id("users"),
	userName: v.string(),
	dayOfWeek: v.number(),
	startTime: v.string(),
	endTime: v.string(),
});

type ShiftInput = {
	userId: Id<"users">;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
};

const ZERO_PADDED_SHIFT_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function assertValidShift(dayOfWeek: number, startTime: string, endTime: string) {
	if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 4) {
		throw new ConvexError(
			`Invalid dayOfWeek: ${dayOfWeek}. Must be an integer between 0 (Monday) and 4 (Friday).`,
		);
	}

	for (const time of [startTime, endTime]) {
		if (!ZERO_PADDED_SHIFT_TIME.test(time)) {
			throw new ConvexError(`Invalid shift time: ${time}. Expected HH:MM.`);
		}
	}

	if (startTime >= endTime) {
		throw new ConvexError("Shift must end after it starts");
	}
}

export async function assertAssignableShifts(
	ctx: QueryCtx,
	semester: string,
	shifts: ShiftInput[],
) {
	const dates = await ctx.db
		.query("semesters")
		.withIndex("by_semester", (q) => q.eq("semester", semester))
		.first();

	for (const shift of shifts) {
		assertValidShift(shift.dayOfWeek, shift.startTime, shift.endTime);

		const user = await ctx.db.get("users", shift.userId);

		if (!user) {
			throw new ConvexError(`User not found: ${shift.userId}`);
		}

		const access = await getUserAccess(ctx, user);

		if (access?.status !== "ACTIVE" || access.role !== "STUDENT") {
			throw new ConvexError(
				`Shifts can only be assigned to active students. Check ${user.name}'s shift on ${WEEKDAY_NAMES[shift.dayOfWeek]} ${shift.startTime}-${shift.endTime}`,
			);
		}

		const classBlockedRanges = getClassBlockedRanges(
			user.schedule?.current?.classes ?? [],
			shift.dayOfWeek,
			dates ?? undefined,
		);

		if (doesShiftConflict(shift.startTime, shift.endTime, classBlockedRanges)) {
			throw new ConvexError(
				`Shift conflicts with class time for ${user.name} on ${WEEKDAY_NAMES[shift.dayOfWeek]} ${shift.startTime}-${shift.endTime}`,
			);
		}
	}
}

export async function listScheduleShifts(ctx: QueryCtx, scheduleId: Id<"staffSchedules">, includeNames = true) {
	const shifts = await ctx.db
		.query("staffShifts")
		.withIndex("by_schedule_and_day", (q) => q.eq("scheduleId", scheduleId))
		.collect();

	const userIds = includeNames ? [...new Set(shifts.map((shift) => shift.userId))] : [];

	const names = new Map(
		await Promise.all(
			userIds.map(async (userId) => [userId, (await ctx.db.get("users", userId))?.name] as const),
		),
	);

	return shifts.map((shift) => ({
		_id: shift._id,
		userId: shift.userId,
		userName: names.get(shift.userId) ?? "Unknown",
		dayOfWeek: shift.dayOfWeek,
		startTime: shift.startTime,
		endTime: shift.endTime,
	}));
}
