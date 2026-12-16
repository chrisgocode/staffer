import { v } from "convex/values";
import { dateInNewYork } from "../lib/read-only-schedule";
import { fitFor, impact, scheduleWindow } from "./upcomingWork";
import { selectedOverlaps } from "../lib/event-fit";
import type { Doc, Id } from "./_generated/dataModel";
import { eventPhase } from "../lib/event-phase";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { applySignupDecision } from "./signupDecision";
import { isEventManager, requireEventManager } from "./permissions";
import { studentsOnShift } from "./schedule/roster";
import { recordFeatureUse } from "./analytics";

const timeslot = v.object({ startTime: v.string(), endTime: v.string() });

const pendingSignup = v.object({
	signupId: v.id("signups"),
	signedUpAt: v.number(),
	studentName: v.string(),
	studentEmail: v.string(),
	timeslots: v.array(timeslot),
	event: v.object({
		id: v.id("events"),
		title: v.string(),
		date: v.string(),
		startTime: v.string(),
		endTime: v.string(),
	}),
	spotsTotal: v.number(),
	scheduledCount: v.number(),
	wouldFill: v.boolean(),
	isFull: v.boolean(),
	scheduleKnown: v.boolean(),
	impacts: v.array(impact),
});

type Roster = { event: Doc<"events">; signups: Doc<"signups">[] };

function addConfirmedEvents(
	calendar: Awaited<ReturnType<typeof scheduleWindow>>,
	rosters: Roster[],
	dates: Set<string>,
	pending: Set<Id<"users">>,
) {
	for (const { event, signups } of rosters) {
		if (!dates.has(event.date)) continue;

		for (const signup of signups) {
			if (signup.status !== "SCHEDULED" || !pending.has(signup.studentId)) continue;
			const work = calendar.byUser.get(signup.studentId) ?? [];
			calendar.byUser.set(signup.studentId, work);

			for (const slot of signup.timeslots.length ? signup.timeslots : [event]) {
				work.push({
					date: event.date, eventId: event._id, status: signup.status,
					startTime: slot.startTime, endTime: slot.endTime,
					title: event.title, location: event.location, coworkers: [],
				});
			}
		}
	}
}

async function approvalFits(ctx: QueryCtx, rosters: Roster[]) {
	const pending = new Set<Id<"users">>();
	const dates = new Set<string>();

	for (const { event, signups } of rosters) {
		for (const signup of signups) {
			if (signup.status !== "PENDING") continue;
			pending.add(signup.studentId);
			dates.add(event.date);
		}
	}

	const fits = new Map<Id<"users">, ReturnType<typeof fitFor>>();

	if (!pending.size) return fits;
	const calendar = await scheduleWindow(ctx, [...dates].toSorted());

	addConfirmedEvents(calendar, rosters, dates, pending);

	await Promise.all([...pending].map(async (id) => {
		const student = await ctx.db.get("users", id);

		if (student) fits.set(id, fitFor(student, calendar, calendar.byUser.get(id) ?? []));
	}));

	return fits;
}

async function approvalContext(ctx: QueryCtx, date?: string) {
	const upcomingEvents = await ctx.db
		.query("events")
		.withIndex("by_date", (q) => date ? q.eq("date", date) : q.gte("date", dateInNewYork()))
		.collect();

	const rosters = await Promise.all(upcomingEvents.map(async (event) => ({
		event,
		signups: await ctx.db.query("signups")
			.withIndex("by_event_id", (q) => q.eq("eventId", event._id)).collect(),
	})));

	const fits = await approvalFits(ctx, rosters);

	function guidance(event: Doc<"events">, signup: Doc<"signups">) {
		const fit = fits.get(signup.studentId)?.(event);

		return {
			scheduleKnown: fit?.scheduleKnown ?? false,
			impacts: selectedOverlaps(fit?.overlaps ?? [], signup.timeslots),
		};
	}

	return { rosters, guidance };
}

export const listPendingSignups = query({
	args: { date: v.optional(v.string()) },
	returns: v.array(pendingSignup),
	handler: async (ctx, { date }) => {
		if (!(await isEventManager(ctx))) return [];

		if (date && date < dateInNewYork()) return [];
		const { rosters, guidance } = await approvalContext(ctx, date);

		const rows = rosters.map(({ event, signups }) => {
			const scheduledCount = signups.filter(
				(signup) => signup.status === "SCHEDULED",
			).length;

			return signups
				.filter((signup) => signup.status === "PENDING")
				.map((signup) => ({
					signupId: signup._id,
					signedUpAt: signup._creationTime,
					studentName: signup.studentName,
					studentEmail: signup.studentEmail,
					timeslots: signup.timeslots,
					event: {
						id: event._id,
						title: event.title,
						date: event.date,
						startTime: event.startTime,
						endTime: event.endTime,
					},
					spotsTotal: event.spotsTotal,
					scheduledCount,
					wouldFill: scheduledCount + 1 === event.spotsTotal,
					isFull: scheduledCount >= event.spotsTotal,
					...guidance(event, signup),
				}));
		});

		return rows.flat().toSorted((a, b) => a.signedUpAt - b.signedUpAt);
	},
});

const DAYS_AFTER_TODAY_IN_THIS_WEEK = 6;

const DAY_MS = 86400000;

export const getTodayTiles = query({
	args: {},
	returns: v.union(
		v.object({
			eventsNeedingStaff: v.number(),
			studentsOnShiftToday: v.number(),
			openEvents: v.array(v.object({
				id: v.id("events"), title: v.string(), date: v.string(), spots: v.number(),
			})),
			roster: v.array(v.object({ id: v.id("staffShifts"), name: v.string(), startTime: v.string(), endTime: v.string() })),
		}),
		v.null(),
	),
	handler: async (ctx) => {
		if (!(await isEventManager(ctx))) return null;

		const today = dateInNewYork();

		const lastDayOfWeek = new Date(Date.parse(today) + DAYS_AFTER_TODAY_IN_THIS_WEEK * DAY_MS)
			.toISOString()
			.slice(0, 10);

		const thisWeek = await ctx.db
			.query("events")
			.withIndex("by_date", (q) => q.gte("date", today).lte("date", lastDayOfWeek))
			.collect();

		const openEvents = thisWeek.filter((event) => event.spotsAvailable > 0);
		const shifts = await studentsOnShift(ctx, today);

		return {
			eventsNeedingStaff: openEvents.length,
			studentsOnShiftToday: new Set(shifts.map((shift) => shift.userId)).size,
			openEvents: openEvents.map(({ _id, title, date, spotsAvailable }) => ({
				id: _id, title, date, spots: spotsAvailable,
			})),
			roster: shifts.toSorted((a, b) => a.startTime.localeCompare(b.startTime))
				.map(({ _id, userName, startTime, endTime }) => ({ id: _id, name: userName, startTime, endTime })),
		};
	},
});

const skipReason = v.union(v.literal("full"), v.literal("past"), v.literal("missing"), v.literal("review"));

export const approveSignups = mutation({
	args: { signupIds: v.array(v.id("signups")) },
	returns: v.object({
		approved: v.array(v.id("signups")),
		skipped: v.array(v.object({ signupId: v.id("signups"), reason: skipReason })),
	}),
	handler: async (ctx, { signupIds }) => {
		const { user } = await requireEventManager(ctx);

		const today = dateInNewYork();
		const approved: Id<"signups">[] = [];
		const skipped: Array<{ signupId: Id<"signups">; reason: typeof skipReason.type }> = [];

		let current: { eventId: Id<"events">; context: Awaited<ReturnType<typeof approvalContext>> } | undefined;

		async function needsReview(event: Doc<"events">, signup: Doc<"signups">) {
			if (current?.eventId !== event._id) {
				current = { eventId: event._id, context: await approvalContext(ctx, event.date) };
			}

			const { scheduleKnown, impacts } = current.context.guidance(event, signup);

			return !scheduleKnown || impacts.length > 0;
		}

		for (const signupId of signupIds) {
			const signup = await ctx.db.get("signups", signupId);
			const event = signup && (await ctx.db.get("events", signup.eventId));

			if (!signup || !event || signup.status !== "PENDING") {
				skipped.push({ signupId, reason: "missing" });
			} else if (eventPhase(event, today) === "past") {
				skipped.push({ signupId, reason: "past" });
			} else if (event.spotsAvailable > 0 && await needsReview(event, signup)) {
				skipped.push({ signupId, reason: "review" });
			} else if ((await applySignupDecision(ctx, signup, event, "SCHEDULED")) === "full") {
				skipped.push({ signupId, reason: "full" });
			} else {
				approved.push(signupId);
			}
		}

		await recordFeatureUse(ctx, user._id, "signups_approved", { approved_count: approved.length, skipped_count: skipped.length });

		return { approved, skipped };
	},
});
