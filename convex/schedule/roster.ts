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

	const withCoverage = await coverageSwaps(ctx, dates);

	async function daysFor(scheduleId: Id<"staffSchedules">, semester: Doc<"semesters">, includeNames: boolean) {
		const shifts = await listScheduleShifts(ctx, scheduleId, includeNames);

		return dates.map((date) => ({
			date,
			daily: withCoverage(date, shiftsForDate({ date, semester, shifts, holidays })),
		}));
	}

	return { holidays, daysFor };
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
	const [today] = await daysFor(schedule._id, semester, true);

	return today.daily;
}

export async function publishedRosters(ctx: QueryCtx, dates: string[], includeNames: boolean) {
	const semesters = await ctx.db.query("semesters").collect();
	const schedules = await listPublishedSchedules(ctx);

	const { holidays, daysFor } = await rosterCalendar(ctx, dates);
	const rosters = [];

	for (const schedule of schedules) {
		const semester = semesters.find((term) => term.semester === schedule.semester);

		if (
			!semester ||
			semester.endDate < dates[0] ||
			semester.startDate > dates[dates.length - 1]
		)
			continue;

		rosters.push(...await daysFor(schedule._id, semester, includeNames));
	}

	return { semesters, holidays, rosters };
}
