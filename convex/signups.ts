import { ConvexError, type Infer, v } from "convex/values";
import { eventPhase } from "../lib/event-phase";
import { dateInNewYork } from "../lib/read-only-schedule";
import {
	type Timeslot,
	sameTimeslots,
	sortTimeslots,
	timeslotsOverlap,
} from "../lib/timeslots";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type QueryCtx, query } from "./_generated/server";
import { assertTime } from "./dateTimeFormat";
import { applySignupDecision, removeSignup } from "./signupDecision";
import { syncOpenSpots } from "./eventCapacity";
import { eventDay, eventManagerIds, notify, tellStudentAboutSignup } from "./inbox";
import {
	type ActiveIdentity,
	getActiveIdentity,
	isEventManager,
	requireEventManager,
	requireStudent,
} from "./permissions";
import { recordFeatureUse } from "./analytics";

function assertStudentsCanStillChangeSignups(event: { date: string }) {
	if (eventPhase(event, dateInNewYork()) === "past") {
		throw new ConvexError("This event has already happened");
	}
}

const MAX_TIMESLOTS = 2;

const timeslotsArg = v.array(
	v.object({ startTime: v.string(), endTime: v.string() }),
);

function validTimeslotsInTimeOrder(
	event: { startTime: string; endTime: string },
	timeslots: Timeslot[],
) {
	if (timeslots.length < 1 || timeslots.length > MAX_TIMESLOTS) {
		throw new ConvexError(
			`A signup takes 1 or ${MAX_TIMESLOTS} time slots, got ${timeslots.length}`,
		);
	}

	for (const slot of timeslots) {
		assertTime(slot.startTime);
		assertTime(slot.endTime);

		if (slot.startTime < event.startTime || slot.endTime > event.endTime) {
			throw new ConvexError("Time slot must be within event duration");
		}

		if (slot.startTime >= slot.endTime) {
			throw new ConvexError("Time slot start must be before end time");
		}
	}

	if (timeslotsOverlap(timeslots)) {
		throw new ConvexError("Time slots must not overlap");
	}

	return sortTimeslots(timeslots);
}

export const signupForEvent = mutation({
	args: {
		eventId: v.id("events"),
		timeslots: timeslotsArg,
	},
	returns: v.id("signups"),
	handler: async (ctx, args) => {
		const { user } = await requireStudent(ctx);
		const userId = user._id;

		const event = await ctx.db.get("events", args.eventId);

		if (!event) {
			throw new ConvexError("Event not found");
		}

		assertStudentsCanStillChangeSignups(event);

		const timeslots = validTimeslotsInTimeOrder(event, args.timeslots);

		const existingSignup = await ctx.db
			.query("signups")
			.withIndex("by_event_and_student", (q) =>
				q.eq("eventId", args.eventId).eq("studentId", userId),
			)
			.unique();

		if (existingSignup) {
			throw new ConvexError("You have already signed up for this event");
		}

		const signupId = await ctx.db.insert("signups", {
			eventId: args.eventId,
			studentId: userId,
			studentName: user.name,
			studentEmail: user.email,
			status: "PENDING",
			timeslots,
		});

		await recordFeatureUse(ctx, userId, "signup_requested", { event_id: args.eventId });

		return signupId;
	},
});

export const editSignupEvent = mutation({
	args: {
		signupId: v.id("signups"),
		timeslots: timeslotsArg,
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user } = await requireStudent(ctx);
		const userId = user._id;

		const signup = await ctx.db.get("signups", args.signupId);

		if (!signup) {
			throw new ConvexError("Signup not found");
		}

		if (signup.studentId !== userId) {
			throw new ConvexError("You can only edit your own signups");
		}

		const event = await ctx.db.get("events", signup.eventId);

		if (!event) {
			throw new ConvexError("Event not found");
		}

		assertStudentsCanStillChangeSignups(event);

		const timeslots = validTimeslotsInTimeOrder(event, args.timeslots);

		if (sameTimeslots(timeslots, signup.timeslots)) return null;

		await ctx.db.patch("signups", args.signupId, { timeslots });
		await applySignupDecision(ctx, signup, event, "PENDING");
		await recordFeatureUse(ctx, userId, "signup_changed", { event_id: signup.eventId });

		return null;
	},
});

export const cancelSignup = mutation({
	args: {
		signupId: v.id("signups"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user } = await requireStudent(ctx);
		const userId = user._id;

		const signup = await ctx.db.get("signups", args.signupId);

		if (!signup) {
			throw new ConvexError("Signup not found");
		}

		if (signup.studentId !== userId) {
			throw new ConvexError("You can only cancel your own signups");
		}

		const eventStillExists = await ctx.db.get("events", signup.eventId);

		if (eventStillExists) assertStudentsCanStillChangeSignups(eventStillExists);

		await removeSignup(ctx, signup);
		await syncOpenSpots(ctx, signup.eventId);
		await recordFeatureUse(ctx, userId, "signup_cancelled", { event_id: signup.eventId });

		if (eventStillExists && signup.status === "SCHEDULED") {
			await notify(ctx, await eventManagerIds(ctx), {
				kind: "signupCancelled",
				subject: signup._id,
				title: "Signup cancelled",
				body: `${user.name} cancelled ${eventStillExists.title} on ${eventDay(eventStillExists.date)}`,
				url: `/admin/event/${eventStillExists._id}`,
			});
		}

		return null;
	},
});

const signupFields = {
	_id: v.id("signups"),
	_creationTime: v.number(),
	eventId: v.id("events"),
	studentId: v.id("users"),
	studentName: v.string(),
	status: v.union(v.literal("PENDING"), v.literal("SCHEDULED")),
	timeslots: timeslotsArg,
};

export const managedSignup = v.object({
	...signupFields,
	studentEmail: v.string(),
	studentImageUrl: v.optional(v.string()),
});

const rosterSignup = v.object({
	...signupFields,
	studentImageUrl: v.optional(v.string()),
});

async function studentImageUrl(ctx: QueryCtx, studentId: Id<"users">) {
	const student = await ctx.db.get("users", studentId);

	if (student?.imageId) {
		return (await ctx.storage.getUrl(student.imageId)) ?? undefined;
	}

	return student?.image || undefined;
}

async function signupsWithStudentImages(
	ctx: QueryCtx,
	eventId: Id<"events">,
) {
	const signups = await ctx.db
		.query("signups")
		.withIndex("by_event_id", (q) => q.eq("eventId", eventId))
		.collect();

	return await Promise.all(
		signups.map(async (signup) => ({
			...signup,
			studentImageUrl: await studentImageUrl(ctx, signup.studentId),
		})),
	);
}

export async function signupsForEventManager(
	ctx: QueryCtx,
	identity: ActiveIdentity,
	event: Doc<"events">,
) {
	const canSeeAllSignups =
		(await isEventManager(ctx)) || event.createdBy === identity.user._id;

	if (!canSeeAllSignups) {
		throw new ConvexError("You are not authorized to view signups for this event");
	}

	return await signupsWithStudentImages(ctx, event._id);
}

async function rosterOf(ctx: QueryCtx, eventId: Id<"events">) {
	const signups = await signupsWithStudentImages(ctx, eventId);

	return signups.map((signup) => ({
		_id: signup._id,
		_creationTime: signup._creationTime,
		eventId: signup.eventId,
		studentId: signup.studentId,
		studentName: signup.studentName,
		status: signup.status,
		timeslots: signup.timeslots,
		studentImageUrl: signup.studentImageUrl,
	}));
}

export const getEventSignups = query({
	args: {
		eventId: v.id("events"),
	},
	returns: v.array(managedSignup),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity) return [];

		const event = await ctx.db.get("events", args.eventId);

		if (!event) {
			throw new ConvexError("Event not found");
		}

		return await signupsForEventManager(ctx, identity, event);
	},
});

export const getEventSignupsBatch = query({
	args: {
		eventIds: v.array(v.id("events")),
	},
	returns: v.record(v.id("events"), v.array(managedSignup)),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity) return {};

		const hasEventManagerAccess = await isEventManager(ctx);

		const signupsByEvent: Record<
			Id<"events">,
			Infer<typeof managedSignup>[]
		> = {};

		for (const eventId of args.eventIds) {
			const event = await ctx.db.get("events", eventId);

			const canSeeAllSignups =
				event !== null &&
				(hasEventManagerAccess || event.createdBy === identity.user._id);

			if (canSeeAllSignups) {
				signupsByEvent[eventId] = await signupsWithStudentImages(ctx, eventId);
			}
		}

		return signupsByEvent;
	},
});

export const getPublicEventSignups = query({
	args: {
		eventId: v.id("events"),
	},
	returns: v.array(rosterSignup),
	handler: async (ctx, args) => {
		if (!(await getActiveIdentity(ctx))) return [];

		return await rosterOf(ctx, args.eventId);
	},
});

export const calendarNames = query({
	args: { eventIds: v.array(v.id("events")) },
	returns: v.record(v.id("events"), v.string()),
	handler: async (ctx, { eventIds }) => {
		if (!(await getActiveIdentity(ctx))) return {};
		const names: Record<Id<"events">, string> = {};

		await Promise.all([...new Set(eventIds)].map(async (eventId) => {
			const scheduled = await ctx.db.query("signups")
				.withIndex("by_event_and_status", (q) => q.eq("eventId", eventId).eq("status", "SCHEDULED"))
				.collect();

			names[eventId] = scheduled.map((signup) => signup.studentName.split(" ")[0]).join(", ");
		}));

		return names;
	},
});

export const getPublicEventSignupsBatch = query({
	args: {
		eventIds: v.array(v.id("events")),
	},
	returns: v.record(v.id("events"), v.array(rosterSignup)),
	handler: async (ctx, args) => {
		if (!(await getActiveIdentity(ctx))) return {};

		const rosterByEvent: Record<
			Id<"events">,
			Infer<typeof rosterSignup>[]
		> = {};

		for (const eventId of args.eventIds) {
			rosterByEvent[eventId] = await rosterOf(ctx, eventId);
		}

		return rosterByEvent;
	},
});

export const mySignupSummaries = query({
	args: {},
	returns: v.array(v.object({
		_id: signupFields._id,
		eventId: signupFields.eventId,
		status: signupFields.status,
		timeslots: signupFields.timeslots,
	})),
	handler: async (ctx) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity) return [];

		const mine = await ctx.db.query("signups")
			.withIndex("by_student_id", (q) => q.eq("studentId", identity.user._id))
			.collect();

		return mine.map(({ _id, eventId, status, timeslots }) => ({ _id, eventId, status, timeslots }));
	},
});

export const getUserSignups = query({
	args: {},
	returns: v.array(
		v.object({
			_id: v.id("signups"),
			_creationTime: v.number(),
			eventId: v.id("events"),
			studentId: v.id("users"),
			studentName: v.string(),
			studentEmail: v.string(),
			status: v.union(v.literal("PENDING"), v.literal("SCHEDULED")),
			timeslots: v.array(
				v.object({ startTime: v.string(), endTime: v.string() }),
			),
			eventTitle: v.string(),
			eventLocation: v.string(),
			eventStartTime: v.string(),
			eventEndTime: v.string(),
		}),
	),
	handler: async (ctx) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity) return [];
		const userId = identity.user._id;

		const signups = await ctx.db
			.query("signups")
			.withIndex("by_student_id", (q) => q.eq("studentId", userId))
			.collect();

		const signupsWithEvents = await Promise.all(
			signups.map(async (signup) => {
				const event = await ctx.db.get("events", signup.eventId);

				if (!event) return null;

				return {
					...signup,
					eventTitle: event.title,
					eventLocation: event.location,
					eventStartTime: event.startTime,
					eventEndTime: event.endTime,
				};
			}),
		);

		return signupsWithEvents.filter((signup) => signup !== null);
	},
});

export const getPendingCountsForEvents = query({
	args: { eventIds: v.array(v.id("events")) },
	returns: v.record(v.id("events"), v.number()),
	handler: async (ctx, args) => {
		if (!(await isEventManager(ctx))) return {};

		const counts: Record<Id<"events">, number> = {};

		for (const eventId of args.eventIds) {
			let count = 0;

			const signupsForEvent = await ctx.db
				.query("signups")
				.withIndex("by_event_id", (q) => q.eq("eventId", eventId))
				.collect();

			for (const s of signupsForEvent) {
				if (s.status === "PENDING") count++;
			}

			counts[eventId] = count;
		}

		return counts;
	},
});

export const getPendingSignupCount = query({
	args: {},
	returns: v.number(),
	handler: async (ctx) => {
		if (!(await isEventManager(ctx))) return 0;

		const upcomingEvents = await ctx.db
			.query("events")
			.withIndex("by_date", (q) => q.gte("date", dateInNewYork()))
			.collect();

		const pendingByEvent = await Promise.all(
			upcomingEvents.map(async (event) => {
				const signups = await ctx.db
					.query("signups")
					.withIndex("by_event_and_status", (q) => q.eq("eventId", event._id).eq("status", "PENDING"))
					.collect();

				return signups.length;
			}),
		);

		return pendingByEvent.reduce((total, count) => total + count, 0);
	},
});

export const isSignedUpForEvent = query({
	args: {
		eventId: v.id("events"),
	},
	returns: v.union(
		v.object({
			_id: v.id("signups"),
			_creationTime: v.number(),
			eventId: v.id("events"),
			studentId: v.id("users"),
			studentName: v.string(),
			studentEmail: v.string(),
			status: v.union(v.literal("PENDING"), v.literal("SCHEDULED")),
			timeslots: v.array(
				v.object({ startTime: v.string(), endTime: v.string() }),
			),
		}),
		v.null(),
	),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity) return null;
		const userId = identity.user._id;

		const signup = await ctx.db
			.query("signups")
			.withIndex("by_event_and_student", (q) =>
				q.eq("eventId", args.eventId).eq("studentId", userId),
			)
			.unique();

		return signup;
	},
});

export const confirmSignup = mutation({
	args: {
		signupId: v.id("signups"),
		confirmed: v.boolean(),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireEventManager(ctx);

		const signup = await ctx.db.get("signups", args.signupId);

		if (!signup) {
			throw new ConvexError("Signup not found");
		}

		const event = await ctx.db.get("events", signup.eventId);

		if (!event) {
			throw new ConvexError("Event not found");
		}

		const result = await applySignupDecision(ctx, signup, event, args.confirmed ? "SCHEDULED" : "PENDING");

		if (result === "full") throw new ConvexError("This event is full");

		return null;
	},
});

export const deleteSignup = mutation({
	args: {
		signupId: v.id("signups"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireEventManager(ctx);

		const signup = await ctx.db.get("signups", args.signupId);

		if (!signup) {
			throw new ConvexError("Signup not found");
		}

		await removeSignup(ctx, signup);
		await syncOpenSpots(ctx, signup.eventId);

		const event = await ctx.db.get("events", signup.eventId);

		if (event) await tellStudentAboutSignup(ctx, signup.status === "PENDING" ? "signupRejected" : "signupRemoved", signup, event);

		return null;
	},
});
