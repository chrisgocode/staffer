import { ConvexError, v, type Infer } from "convex/values";
import { newYorkMinute } from "../lib/next-up";
import { shiftsForDate } from "../lib/read-only-schedule";
import type { Timeslot } from "../lib/timeslots";
import type { Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { getActiveIdentity } from "./permissions";
import { listPublishedSchedules } from "./schedule/status";
import { listScheduleShifts } from "./schedule/shifts";

const work = v.object({
	date: v.string(),
	startTime: v.string(),
	endTime: v.string(),
	title: v.string(),
	location: v.string(),
	eventId: v.optional(v.id("events")),
	status: v.union(v.literal("SCHEDULED"), v.literal("PENDING")),
	coworkers: v.array(v.string()),
});

type Work = Infer<typeof work>;

type Window = { dates: string[]; userId: Id<"users"> };

function overlaps(a: Timeslot, b: Timeslot) {
	return a.startTime < b.endTime && b.startTime < a.endTime;
}

function firstNames(names: string[]) {
	return [...new Set(names.map((name) => name.trim().split(/\s+/)[0]))];
}

async function shiftsInWindow(ctx: QueryCtx, { dates, userId }: Window) {
	const semesters = await ctx.db.query("semesters").collect();
	const schedules = await listPublishedSchedules(ctx);

	const holidays = (
		await ctx.db
			.query("holidays")
			.withIndex("by_date", (q) =>
				q.gte("date", dates[0]).lte("date", dates[dates.length - 1]),
			)
			.collect()
	).map((h) => ({ date: h.date, isSubstitution: h.isSubstitution ?? false }));

	const items: Work[] = [];

	for (const schedule of schedules) {
		const semester = semesters.find((term) => term.semester === schedule.semester);

		if (
			!semester ||
			semester.endDate < dates[0] ||
			semester.startDate > dates[dates.length - 1]
		)
			continue;
		const shifts = await listScheduleShifts(ctx, schedule._id);

		for (const date of dates) {
			const daily = shiftsForDate({ date, semester, shifts, holidays });

			for (const shift of daily.filter((s) => s.userId === userId)) {
				const peers = daily.filter((s) => s.userId !== userId && overlaps(s, shift));
				items.push({
					date,
					startTime: shift.startTime,
					endTime: shift.endTime,
					title: "Newbury Center shift",
					location: "Newbury Center",
					status: "SCHEDULED",
					coworkers: firstNames(peers.map((s) => s.userName)),
				});
			}
		}
	}

	return items;
}

async function signupsInWindow(ctx: QueryCtx, { dates, userId }: Window) {
	const mine = await ctx.db
		.query("signups")
		.withIndex("by_student_id", (q) => q.eq("studentId", userId))
		.collect();

	const items: Work[] = [];

	for (const signup of mine) {
		const event = await ctx.db.get("events", signup.eventId);

		if (!event || !dates.includes(event.date)) continue;

		const roster = await ctx.db
			.query("signups")
			.withIndex("by_event_id", (q) => q.eq("eventId", event._id))
			.collect();

		const peers = roster.filter(
			(s) => s.studentId !== userId && s.status === "SCHEDULED",
		);

		for (const slot of signup.timeslots.length ? signup.timeslots : [event]) {
			const coworkers = peers.filter(
				(peer) =>
					!peer.timeslots.length ||
					peer.timeslots.some((other) => overlaps(other, slot)),
			);

			items.push({
				date: event.date,
				startTime: slot.startTime,
				endTime: slot.endTime,
				title: event.title,
				location: event.location,
				eventId: event._id,
				status: signup.status,
				coworkers: firstNames(coworkers.map((s) => s.studentName)),
			});
		}
	}

	return items;
}

export const getMyUpcomingWork = query({
	args: { days: v.number(), refreshDate: v.optional(v.string()) },
	returns: v.object({ items: v.array(work), next: v.union(work, v.null()) }),
	handler: async (ctx, { days }) => {
		const identity = await getActiveIdentity(ctx);

		if (identity?.access.role !== "STUDENT") return { items: [], next: null };

		if (!Number.isInteger(days) || days < 1 || days > 366)
			throw new ConvexError("Choose a window of 1 to 366 days");
		const now = newYorkMinute();
		const start = Date.parse(now.slice(0, 10));

		const dates = Array.from({ length: days }, (_, index) =>
			new Date(start + index * 86400000).toISOString().slice(0, 10),
		);

		const range = { dates, userId: identity.user._id };

		const [shifts, signups] = await Promise.all([
			shiftsInWindow(ctx, range),
			signupsInWindow(ctx, range),
		]);

		const items = [...shifts, ...signups]
			.filter((item) => item.date + "T" + item.endTime > now)
			.toSorted(
				(a, b) =>
					a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
			);

		return { items, next: items.find((item) => item.status === "SCHEDULED") ?? null };
	},
});
