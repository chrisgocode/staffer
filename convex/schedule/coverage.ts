import { shiftsForDate } from "../../lib/read-only-schedule";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { effectiveStatus } from "./status";

type DailyShift = { _id: Id<"staffShifts">; userId: Id<"users"> };

export async function coverageSwaps(ctx: QueryCtx, dates: string[]) {
	const covered = await ctx.db.query("coverageRequests")
		.withIndex("by_status_and_date", (q) => q.eq("status", "COVERED").gte("date", dates[0]).lte("date", dates[dates.length - 1]))
		.collect();

	const swaps = new Map<string, { userId: Id<"users">; userName: string }>();

	for (const request of covered) {
		const volunteer = request.coveredBy && await ctx.db.get("users", request.coveredBy);

		if (volunteer) swaps.set(`${request.shiftId}|${request.date}`, { userId: volunteer._id, userName: volunteer.name });
	}

	function withCoverage<T extends DailyShift>(date: string, daily: T[]): T[] {
		return daily.map((shift) => ({ ...shift, ...swaps.get(`${shift._id}|${date}`) }));
	}

	async function shiftsTakenBy(userId: Id<"users">) {
		const shiftIds = new Set(covered.flatMap((request) => request.coveredBy === userId ? [request.shiftId] : []));
		const shifts = await Promise.all([...shiftIds].map((shiftId) => ctx.db.get("staffShifts", shiftId)));

		return shifts.filter((shift) => shift !== null);
	}

	return { withCoverage, shiftsTakenBy };
}

export async function shiftOccurrence(ctx: QueryCtx, shiftId: Id<"staffShifts">, date: string) {
	const shift = await ctx.db.get("staffShifts", shiftId);
	const schedule = shift && await ctx.db.get("staffSchedules", shift.scheduleId);

	if (!shift || !schedule || effectiveStatus(schedule) !== "PUBLISHED") return null;

	const semester = await ctx.db.query("semesters").withIndex("by_semester", (q) => q.eq("semester", schedule.semester)).first();

	const holidays = (await ctx.db.query("holidays").withIndex("by_date", (q) => q.eq("date", date)).collect())
		.map((holiday) => ({ date: holiday.date, isSubstitution: holiday.isSubstitution ?? false }));

	const happens = semester && shiftsForDate({ date, semester, shifts: [shift], holidays }).length > 0;

	return happens ? shift : null;
}

export async function isStale(ctx: QueryCtx, request: Doc<"coverageRequests">) {
	const shift = await shiftOccurrence(ctx, request.shiftId, request.date);

	return shift === null || shift.startTime !== request.startTime || shift.endTime !== request.endTime;
}
