import { v } from "convex/values";
import { dateInNewYork, shiftsForDate } from "../lib/read-only-schedule";
import { availabilityFor, impact } from "./upcomingWork";
import { selectedOverlaps } from "../lib/event-fit";
import type { Doc, Id } from "./_generated/dataModel";
import { eventPhase } from "../lib/event-phase";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { confirmedCount, syncOpenSpots } from "./eventCapacity";
import { isEventManager, requireEventManager } from "./permissions";
import { queuePush } from "./push";
import { listScheduleShifts } from "./schedule/shifts";
import { listPublishedSchedules } from "./schedule/status";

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

async function requestFit(ctx: QueryCtx, studentId: Id<"users">, dates: string[]) {
	const student = await ctx.db.get("users", studentId);

	if (!student) return null;

	return (await availabilityFor(ctx, student, dates)).fit;
}

export const listPendingSignups = query({
	args: {},
	returns: v.array(pendingSignup),
	handler: async (ctx) => {
		if (!(await isEventManager(ctx))) return [];

		const upcomingEvents = await ctx.db
			.query("events")
			.withIndex("by_date", (q) => q.gte("date", dateInNewYork()))
			.collect();

		const dates = [...new Set(upcomingEvents.map((event) => event.date))];
		const fits = new Map<Id<"users">, ReturnType<typeof requestFit>>();

		async function guidance(event: Doc<"events">, signup: Doc<"signups">) {
			const lookup = fits.get(signup.studentId) ?? requestFit(ctx, signup.studentId, dates);
			fits.set(signup.studentId, lookup);
			const fit = (await lookup)?.(event);

			return {
				scheduleKnown: fit?.scheduleKnown ?? false,
				impacts: selectedOverlaps(fit?.overlaps ?? [], signup.timeslots),
			};
		}

		const rows = await Promise.all(
			upcomingEvents.map(async (event) => {
				const signups = await ctx.db
					.query("signups")
					.withIndex("by_event_id", (q) => q.eq("eventId", event._id))
					.collect();

				const scheduledCount = signups.filter(
					(signup) => signup.status === "SCHEDULED",
				).length;

				return await Promise.all(
					signups
						.filter((signup) => signup.status === "PENDING")
						.map(async (signup) => ({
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
							...await guidance(event, signup),
						})),
				);
			}),
		);

		return rows.flat().toSorted((a, b) => a.signedUpAt - b.signedUpAt);
	},
});

const DAYS_AFTER_TODAY_IN_THIS_WEEK = 6;

const DAY_MS = 86400000;

async function studentsOnShift(ctx: QueryCtx, date: string) {
	const semester = (await ctx.db.query("semesters").collect()).find(
		(term) => term.startDate <= date && date <= term.endDate,
	);

	const schedule = (await listPublishedSchedules(ctx)).find(
		(published) => published.semester === semester?.semester,
	);

	if (!semester || !schedule) return [];

	const holidays = (
		await ctx.db
			.query("holidays")
			.withIndex("by_date", (q) => q.eq("date", date))
			.collect()
	).map((holiday) => ({ date: holiday.date, isSubstitution: holiday.isSubstitution ?? false }));

	const shifts = shiftsForDate({
		date,
		semester,
		shifts: await listScheduleShifts(ctx, schedule._id),
		holidays,
	});

	return shifts;
}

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

const skipReason = v.union(v.literal("full"), v.literal("past"), v.literal("missing"));

export const approveSignups = mutation({
	args: { signupIds: v.array(v.id("signups")) },
	returns: v.object({
		approved: v.array(v.id("signups")),
		skipped: v.array(v.object({ signupId: v.id("signups"), reason: skipReason })),
	}),
	handler: async (ctx, { signupIds }) => {
		await requireEventManager(ctx);

		const today = dateInNewYork();
		const approved: Id<"signups">[] = [];
		const skipped: Array<{ signupId: Id<"signups">; reason: typeof skipReason.type }> = [];

		for (const signupId of signupIds) {
			const signup = await ctx.db.get("signups", signupId);
			const event = signup && (await ctx.db.get("events", signup.eventId));

			if (!signup || !event || signup.status !== "PENDING") {
				skipped.push({ signupId, reason: "missing" });
			} else if (eventPhase(event, today) === "past") {
				skipped.push({ signupId, reason: "past" });
			} else if ((await confirmedCount(ctx, event._id)) >= event.spotsTotal) {
				skipped.push({ signupId, reason: "full" });
			} else {
				await ctx.db.patch("signups", signupId, { status: "SCHEDULED" });
				await syncOpenSpots(ctx, event._id);
				approved.push(signupId);

				const day = new Date(`${event.date}T12:00:00Z`).toLocaleDateString("en-US", {
					weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
				});

				await queuePush(ctx, signup.studentId, {
					title: "Signup approved", body: `${event.title} on ${day}`, url: `/student/events?event=${event._id}`,
				});
			}
		}

		return { approved, skipped };
	},
});
