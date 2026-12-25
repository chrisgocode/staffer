import { shiftsForDate } from "../../lib/read-only-schedule";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { coverageSwaps } from "./coverage";
import { listScheduleShifts } from "./shifts";
import { listPublishedSchedules } from "./status";

async function rosterCalendar(ctx: QueryCtx, dates: string[]) {
	const holidays = (
		await ctx.db
			.query("holidays")
			.withIndex("by_date", (q) =>
				q.gte("date", dates[0]).lte("date", dates[dates.length - 1]),
			)
			.collect()
	).map((h) => ({ date: h.date, isSubstitution: h.isSubstitution ?? false }));

	const { withCoverage, shiftsTakenBy } = await coverageSwaps(ctx, dates);

	function daysFor<T extends { _id: Id<"staffShifts">; userId: Id<"users">; dayOfWeek: number }>(semester: Doc<"semesters">, shifts: T[]) {
		return dates.map((date) => ({
			date,
			daily: withCoverage(date, shiftsForDate({ date, semester, shifts, holidays })),
		}));
	}

	return { holidays, shiftsTakenBy, daysFor };
}

export async function studentsOnShift(ctx: QueryCtx, date: string) {
	const semester = (await ctx.db.query("semesters").collect()).find(
		(term) => term.startDate <= date && date <= term.endDate,
	);

	const schedule = (await listPublishedSchedules(ctx)).find(
		(published) => published.semester === semester?.semester,
	);

	if (!semester || !schedule) return [];

	const { daysFor } = await rosterCalendar(ctx, [date]);
	const [today] = daysFor(semester, await listScheduleShifts(ctx, schedule._id));

	return today.daily;
}

export async function publishedCalendar(ctx: QueryCtx, dates: string[]) {
	const semesters = await ctx.db.query("semesters").collect();
	const published = await listPublishedSchedules(ctx);
	const { holidays, shiftsTakenBy, daysFor } = await rosterCalendar(ctx, dates);

	const schedules = published.flatMap(({ _id, semester: name }) => {
		const semester = semesters.find((term) => term.semester === name);

		return semester && semester.endDate >= dates[0] && semester.startDate <= dates[dates.length - 1]
			? [{ scheduleId: _id, semester }]
			: [];
	});

	async function rosters(includeNames: boolean) {
		const days = await Promise.all(schedules.map(async ({ scheduleId, semester }) =>
			daysFor(semester, await listScheduleShifts(ctx, scheduleId, includeNames)),
		));

		return days.flat();
	}

	async function shiftsWorkedBy(userId: Id<"users">) {
		const taken = await shiftsTakenBy(userId);

		const days = await Promise.all(schedules.map(async ({ scheduleId, semester }) => {
			const own = await ctx.db.query("staffShifts")
				.withIndex("by_schedule_and_user", (q) => q.eq("scheduleId", scheduleId).eq("userId", userId))
				.collect();

			const fromOthers = taken.filter((shift) => shift.scheduleId === scheduleId && shift.userId !== userId);

			return daysFor(semester, [...own, ...fromOthers].toSorted((a, b) => a._creationTime - b._creationTime));
		}));

		return days.flat().flatMap(({ date, daily }) =>
			daily.flatMap((shift) => shift.userId === userId ? [{ date, startTime: shift.startTime, endTime: shift.endTime }] : []),
		);
	}

	return { semesters, holidays, rosters, shiftsWorkedBy };
}
