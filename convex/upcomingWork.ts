import { groupBy } from "../lib/group-by";
import { ConvexError, v, type Infer } from "convex/values";
import { getBlockedRangesFromPreferences, getClassBlockedRanges, classMeetsDuringSemester } from "../lib/schedule-conflict-utils";
import { newYorkMinute } from "../lib/next-up";
import { shiftsForDate } from "../lib/read-only-schedule";
import type { Timeslot } from "../lib/timeslots";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { getActiveIdentity } from "./permissions";
import { listPublishedSchedules } from "./schedule/status";
import { coverageSwaps } from "./schedule/coverage";
import { listScheduleShifts } from "./schedule/shifts";

const work = v.object({
	date: v.string(),
	startTime: v.string(),
	endTime: v.string(),
	title: v.string(),
	location: v.string(),
	eventId: v.optional(v.id("events")),
	shiftId: v.optional(v.id("staffShifts")),
	status: v.union(v.literal("SCHEDULED"), v.literal("PENDING")),
	coworkers: v.array(v.string()),
});

type Work = Infer<typeof work>;

type Window = { dates: string[]; userId: Id<"users">; includePeers: boolean };

function overlaps(a: Timeslot, b: Timeslot) {
	return a.startTime < b.endTime && b.startTime < a.endTime;
}

function firstNames(names: string[]) {
	return [...new Set(names.map((name) => name.trim().split(/\s+/)[0]))];
}

type DailyShift = Timeslot & { userId: Id<"users">; userName: string };

function coworkersFor(viewer: Window | undefined, daily: DailyShift[], shift: DailyShift) {
	if (!viewer?.includePeers) return [];

	return daily.filter((s) => s.userId !== shift.userId && overlaps(s, shift));
}

export async function scheduleWindow(ctx: QueryCtx, dates: string[], viewer?: Window) {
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

	const byUser = new Map<Id<"users">, Work[]>();
	const withCoverage = await coverageSwaps(ctx, dates);

	for (const schedule of schedules) {
		const semester = semesters.find((term) => term.semester === schedule.semester);

		if (
			!semester ||
			semester.endDate < dates[0] ||
			semester.startDate > dates[dates.length - 1]
		)
			continue;
		const shifts = await listScheduleShifts(ctx, schedule._id, viewer?.includePeers ?? false);

		for (const date of dates) {
			const daily = withCoverage(date, shiftsForDate({ date, semester, shifts, holidays }));

			const selected = viewer ? daily.filter((s) => s.userId === viewer.userId) : daily;

			for (const shift of selected) {
				const items = byUser.get(shift.userId) ?? [];
				byUser.set(shift.userId, items);
				const peers = coworkersFor(viewer, daily, shift);
				items.push({
					date,
					shiftId: shift._id,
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

	return { byUser, semesters, holidays };
}

async function signupsInWindow(ctx: QueryCtx, { dates, userId, includePeers }: Window) {
	const mine = await ctx.db
		.query("signups")
		.withIndex("by_student_id", (q) => q.eq("studentId", userId))
		.collect();

	const items: Work[] = [];

	for (const signup of mine) {
		const event = await ctx.db.get("events", signup.eventId);

		if (!event || !dates.includes(event.date)) continue;

		const roster = includePeers ? await ctx.db
			.query("signups")
			.withIndex("by_event_id", (q) => q.eq("eventId", event._id))
			.collect() : [];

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

		const range = { dates, userId: identity.user._id, includePeers: true };

		const [calendar, signups] = await Promise.all([
			scheduleWindow(ctx, dates, range),
			signupsInWindow(ctx, range),
		]);

		const shifts = calendar.byUser.get(range.userId) ?? [];

		const items = [...shifts, ...signups]
			.filter((item) => item.date + "T" + item.endTime > now)
			.toSorted(
				(a, b) =>
					a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
			);

		return { items, next: items.find((item) => item.status === "SCHEDULED") ?? null };
	},
});

function weekdayIndexOf(date: string) {
	return new Date(`${date}T00:00:00Z`).getUTCDay() - 1;
}

export const impact = v.object({
	source: v.union(v.literal("class"), v.literal("preference"), v.literal("work")),
	startTime: v.string(),
	endTime: v.string(),
});

function affectedTimes(event: Timeslot, ranges: Infer<typeof impact>[]) {
	return ranges.flatMap((range) => overlaps(event, range) ? [{
		source: range.source,
		startTime: range.startTime < event.startTime ? event.startTime : range.startTime,
		endTime: range.endTime > event.endTime ? event.endTime : range.endTime,
	}] : []).toSorted((a, b) => a.startTime.localeCompare(b.startTime));
}

export const getMyEventFit = query({
	args: { eventId: v.id("events") },
	returns: v.union(v.null(), v.object({
		scheduleKnown: v.boolean(),
		overlaps: v.array(impact),
	})),
	handler: async (ctx, { eventId }) => {
		const identity = await getActiveIdentity(ctx);

		if (identity?.access.role !== "STUDENT") return null;
		const event = await ctx.db.get("events", eventId);

		if (!event) return null;
		const lookup = await availabilityFor(ctx, identity.user, [event.date]);

		return lookup.fit(event);
	},
});

export async function availabilityFor(ctx: QueryCtx, user: Doc<"users">, dates: string[]) {
	const range = { dates, userId: user._id, includePeers: false };

	const [calendar, signups] = await Promise.all([
		scheduleWindow(ctx, dates, range),
		signupsInWindow(ctx, range),
	]);

	const workItems = [...(calendar.byUser.get(user._id) ?? []), ...signups];

	return { fit: fitFor(user, calendar, workItems), workItems };
}

export function fitFor(
	user: Doc<"users">,
	calendar: Awaited<ReturnType<typeof scheduleWindow>>,
	workItems: Pick<Work, "date" | "eventId" | "status" | "startTime" | "endTime">[],
) {
	const workByDate = groupBy(workItems, (item) => item.date);

	function fit(event: Timeslot & { date: string; _id?: Id<"events"> }) {
		const { date } = event;
		const holiday = calendar.holidays.find((item) => item.date === date);
		const regularDay = holiday ? null : weekdayIndexOf(date);
		const classDay = holiday?.isSubstitution ? 0 : regularDay;
		const term = calendar.semesters.find((s) => s.startDate <= date && date <= s.endDate);
		const classes = user.schedule?.current?.classes;

		const meetings = classDay === null ? [] : getClassBlockedRanges(
			classes ?? [], classDay, { startDate: date, endDate: date },
		);

		const preferences = term ? getBlockedRangesFromPreferences(
			user.preferences?.schedule, term.semester, weekdayIndexOf(date),
		) : [];

		const confirmed = (workByDate.get(date) ?? []).flatMap((item) =>
			item.status === "SCHEDULED" && item.eventId !== event._id
				? [{ ...item, source: "work" as const }]
				: [],
		);

		return {
			scheduleKnown: !!term && !!classes && (classes.length === 0 ||
				classes.some((meeting) => classMeetsDuringSemester(meeting.dates, term))),
			overlaps: affectedTimes(event, [...meetings, ...preferences, ...confirmed]),
		};
	}

	return fit;
}

export const listMyFits = query({
	args: { refreshDate: v.optional(v.string()) },
	returns: v.union(v.null(), v.object({
		ids: v.array(v.id("events")),
		unknown: v.boolean(),
		blocked: v.object({ class: v.number(), preference: v.number(), work: v.number() }),
	})),
	handler: async (ctx) => {
		const identity = await getActiveIdentity(ctx);

		if (identity?.access.role !== "STUDENT") return null;
		const now = newYorkMinute();

		const events = await ctx.db.query("events")
			.withIndex("by_date", (q) => q.gte("date", now.slice(0, 10))).collect();

		const open = events.filter((event) => event.spotsAvailable > 0 && event.date + "T" + event.endTime > now);

		const blocked = { class: 0, preference: 0, work: 0 };

		if (!open.length) return { ids: [], unknown: false, blocked };
		const dates = [...new Set(open.map((event) => event.date))].toSorted();
		const lookup = await availabilityFor(ctx, identity.user, dates);
		const requested = new Set(lookup.workItems.map((item) => item.eventId));
		const ids: Id<"events">[] = [];
		let unknown = false;

		for (const event of open) {
			if (requested.has(event._id)) continue;
			const result = lookup.fit(event);

			if (!result.scheduleKnown) unknown = true;
			else if (!result.overlaps.length) ids.push(event._id);

			for (const source of new Set(result.overlaps.map((overlap) => overlap.source))) blocked[source] += 1;
		}

		return { ids, unknown, blocked };
	},
});
