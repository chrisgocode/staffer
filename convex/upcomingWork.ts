import { groupBy } from "../lib/group-by";
import { ConvexError, v, type Infer } from "convex/values";
import { getBlockedRangesFromPreferences, getClassBlockedRanges, classMeetsDuringSemester } from "../lib/schedule-conflict-utils";
import { newYorkMinute } from "../lib/next-up";
import type { Timeslot } from "../lib/timeslots";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { getActiveIdentity } from "./permissions";
import { publishedCalendar } from "./schedule/roster";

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

type WorkItem = Pick<Work, "date" | "eventId" | "status" | "startTime" | "endTime">;

function overlaps(a: Timeslot, b: Timeslot) {
	return a.startTime < b.endTime && b.startTime < a.endTime;
}

function firstNames(names: string[]) {
	return [...new Set(names.map((name) => name.trim().split(/\s+/)[0]))];
}

type DailyShift = Timeslot & { userId: Id<"users">; userName: string };

function coworkersFor(daily: DailyShift[], shift: DailyShift) {
	return daily.filter((s) => s.userId !== shift.userId && overlaps(s, shift));
}

export async function scheduleWindow(ctx: QueryCtx, dates: string[], viewerId?: Id<"users">) {
	const { semesters, holidays, rosters } = await publishedCalendar(ctx, dates);
	const byUser = new Map<Id<"users">, Work[]>();

	for (const { date, daily } of await rosters(viewerId !== undefined)) {
		const selected = viewerId ? daily.filter((s) => s.userId === viewerId) : daily;

		for (const shift of selected) {
			const items = byUser.get(shift.userId) ?? [];
			byUser.set(shift.userId, items);
			const peers = viewerId ? coworkersFor(daily, shift) : [];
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

	return { byUser, semesters, holidays };
}

async function signupsInWindow(ctx: QueryCtx, dates: string[], userId: Id<"users">) {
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

		const userId = identity.user._id;

		const [calendar, signups] = await Promise.all([
			scheduleWindow(ctx, dates, userId),
			signupsInWindow(ctx, dates, userId),
		]);

		const shifts = calendar.byUser.get(userId) ?? [];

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
		const availabilityOf = await availabilityOn(ctx, [event.date]);
		const lookup = await availabilityOf(identity.user);

		return lookup.fit(event);
	},
});

export async function availabilityOn(ctx: QueryCtx, dates: string[]) {
	const calendar = await publishedCalendar(ctx, dates);

	const events = await ctx.db.query("events")
		.withIndex("by_date", (q) => q.gte("date", dates[0]).lte("date", dates[dates.length - 1]))
		.collect();

	const eventsById = new Map(events.map((event) => [event._id, event]));

	return async function availabilityOf(user: Doc<"users">) {
		const [shifts, signups] = await Promise.all([
			calendar.shiftsWorkedBy(user._id),
			ctx.db.query("signups").withIndex("by_student_id", (q) => q.eq("studentId", user._id)).collect(),
		]);

		const workItems: WorkItem[] = [
			...shifts.map((shift) => ({ ...shift, status: "SCHEDULED" as const })),
			...signups.flatMap(({ eventId, status, timeslots }) => {
				const event = eventsById.get(eventId);

				if (!event || !dates.includes(event.date)) return [];

				return (timeslots.length ? timeslots : [event])
					.map(({ startTime, endTime }) => ({ date: event.date, eventId, status, startTime, endTime }));
			}),
		];

		return { fit: fitFor(user, calendar, workItems), workItems };
	};
}

export function fitFor(
	user: Doc<"users">,
	calendar: Pick<Awaited<ReturnType<typeof publishedCalendar>>, "semesters" | "holidays">,
	workItems: WorkItem[],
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
			item.status === "SCHEDULED" && (event._id === undefined || item.eventId !== event._id)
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
		const availabilityOf = await availabilityOn(ctx, dates);
		const lookup = await availabilityOf(identity.user);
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
