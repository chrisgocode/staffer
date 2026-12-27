import { ConvexError, type ObjectType, v } from "convex/values";
import { dateInNewYork } from "../lib/read-only-schedule";
import type { Doc, Id } from "./_generated/dataModel";
import { type MutationCtx, mutation, query } from "./_generated/server";
import { removeSignup } from "./signupDecision";
import { assertDate, assertTime } from "./dateTimeFormat";
import { confirmedCount, syncOpenSpots } from "./eventCapacity";
import { eventDay, eventWhen, notify, retract, signedUpStudents, tellStudentAboutSignup } from "./inbox";
import { getActiveIdentity, isEventManager, requireEventManager } from "./permissions";
import { recordFeatureUse } from "./analytics";
import { managedSignup, signupsForEventManager } from "./signups";

function assertValidSpotsTotal(spotsTotal: number) {
	if (!Number.isInteger(spotsTotal) || spotsTotal < 1) {
		throw new ConvexError("Total spots must be a whole number greater than 0");
	}
}

const eventSchema = v.object({
	_id: v.id("events"),
	_creationTime: v.number(),
	title: v.string(),
	description: v.optional(v.string()),
	location: v.string(),
	date: v.string(),
	startTime: v.string(),
	endTime: v.string(),
	createdBy: v.id("users"),
	spotsAvailable: v.number(),
	spotsTotal: v.number(),
	updatedAt: v.number(),
});

export const listEvents = query({
	args: {},
	returns: v.array(eventSchema),
	handler: async (ctx) => {
		if (!(await getActiveIdentity(ctx))) return [];

		return await ctx.db
			.query("events")
			.withIndex("by_start_and_end_time")
			.collect();
	},
});

export const listUpcomingEvents = query({
	args: {},
	returns: v.array(eventSchema),
	handler: async (ctx) => {
		if (!(await getActiveIdentity(ctx))) return [];

		const events = await ctx.db
			.query("events")
			.withIndex("by_date", (q) => q.gte("date", dateInNewYork()))
			.order("asc")
			.collect();

		return events;
	},
});

export const listManagedEvents = query({
	args: {},
	returns: v.array(v.object({ ...eventSchema.fields, pendingCount: v.number() })),
	handler: async (ctx) => {
		if (!(await isEventManager(ctx))) return [];

		const events = await ctx.db.query("events").withIndex("by_date").collect();

		const pending = await ctx.db
			.query("signups")
			.withIndex("by_status", (q) => q.eq("status", "PENDING"))
			.collect();

		const pendingByEvent = new Map<Id<"events">, number>();

		for (const { eventId } of pending) {
			pendingByEvent.set(eventId, (pendingByEvent.get(eventId) ?? 0) + 1);
		}

		const rows = events.map((event) => ({
			...event,
			pendingCount: pendingByEvent.get(event._id) ?? 0,
		}));

		return rows.toSorted(
			(a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
		);
	},
});

export const getManagedEvent = query({
	args: { eventId: v.string() },
	returns: v.union(
		v.null(),
		v.object({ event: eventSchema, signups: v.array(managedSignup) }),
	),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);
		const eventId = ctx.db.normalizeId("events", args.eventId);

		if (!identity || !eventId) return null;

		const event = await ctx.db.get("events", eventId);

		if (!event) return null;

		return { event, signups: await signupsForEventManager(ctx, identity, event) };
	},
});

export const getEventsByDateRange = query({
	args: {
		startDate: v.string(),
		endDate: v.string(),
	},
	returns: v.array(eventSchema),
	handler: async (ctx, args) => {
		if (!(await getActiveIdentity(ctx))) return [];

		return await ctx.db
			.query("events")
			.withIndex("by_date", (q) =>
				q.gte("date", args.startDate).lte("date", args.endDate),
			)
			.collect();
	},
});

export const getEvent = query({
	args: { eventId: v.string() },
	returns: v.union(v.null(), eventSchema),
	handler: async (ctx, args) => {
		if (!(await getActiveIdentity(ctx))) return null;

		const eventId = ctx.db.normalizeId("events", args.eventId);

		return eventId && await ctx.db.get("events", eventId);
	},
});

export const createEvent = mutation({
	args: {
		title: v.string(),
		description: v.optional(v.string()),
		location: v.string(),
		date: v.string(),
		startTime: v.string(),
		endTime: v.string(),
		spotsTotal: v.number(),
	},
	returns: v.id("events"),
	handler: async (ctx, args) => {
		const { user } = await requireEventManager(ctx);

		assertDate(args.date);
		assertTime(args.startTime);
		assertTime(args.endTime);

		if (args.startTime >= args.endTime) {
			throw new ConvexError("Event end time must be after start time");
		}

		assertValidSpotsTotal(args.spotsTotal);

		const eventId = await ctx.db.insert("events", {
			title: args.title,
			description: args.description,
			location: args.location,
			date: args.date,
			startTime: args.startTime,
			endTime: args.endTime,
			createdBy: user._id,
			spotsTotal: args.spotsTotal,
			spotsAvailable: args.spotsTotal,
			updatedAt: Date.now(),
		});

		await recordFeatureUse(ctx, user._id, "event_created", { event_id: eventId, spots_total: args.spotsTotal });

		return eventId;
	},
});

const eventChanges = {
	title: v.optional(v.string()),
	description: v.optional(v.string()),
	location: v.optional(v.string()),
	date: v.optional(v.string()),
	startTime: v.optional(v.string()),
	endTime: v.optional(v.string()),
	spotsTotal: v.optional(v.number()),
};

type EventChanges = ObjectType<typeof eventChanges>;

export const updateEvent = mutation({
	args: { eventId: v.id("events"), ...eventChanges },
	returns: v.null(),
	handler: async (ctx, { eventId, ...changes }) => {
		const { user: manager } = await requireEventManager(ctx);

		const existingEvent = await ctx.db.get("events", eventId);

		if (!existingEvent) {
			throw new ConvexError("Event not found");
		}

		assertChangedDateAndTimeFormats(changes);

		if (changes.spotsTotal !== undefined) {
			await assertSpotsCoverConfirmedSignups(ctx, eventId, changes.spotsTotal);
		}

		if (changes.startTime !== undefined || changes.endTime !== undefined) {
			await assertSignupsFitNewHours(ctx, eventId, {
				startTime: changes.startTime ?? existingEvent.startTime,
				endTime: changes.endTime ?? existingEvent.endTime,
			});
		}

		await ctx.db.patch("events", eventId, {
			...providedChanges(changes),
			updatedAt: Date.now(),
		});

		await syncOpenSpots(ctx, eventId);

		const event = await ctx.db.get("events", eventId);
		const moved = event && (["date", "startTime", "endTime", "location"] as const).some((field) => event[field] !== existingEvent[field]);

		if (moved) {
			await notify(ctx, await signedUpStudents(ctx, eventId), {
				kind: "eventChanged",
				subject: eventId,
				title: "Event changed",
				body: `${event.title} is now ${eventWhen(event)} at ${event.location}`,
				url: `/student/events?event=${eventId}`,
			});
		}

		await recordFeatureUse(ctx, manager._id, "event_updated", {
			event_id: eventId,
			moved: Boolean(moved),
			spots_changed: event?.spotsTotal !== existingEvent.spotsTotal,
		});

		return null;
	},
});

function assertChangedDateAndTimeFormats(changes: EventChanges) {
	if (changes.date !== undefined) assertDate(changes.date);

	if (changes.startTime !== undefined) assertTime(changes.startTime);

	if (changes.endTime !== undefined) assertTime(changes.endTime);
}

function providedChanges(changes: EventChanges): Partial<Doc<"events">> {
	const provided: Partial<Doc<"events">> = {};

	if (changes.title !== undefined) provided.title = changes.title;

	if (changes.description !== undefined) {
		provided.description = changes.description;
	}

	if (changes.location !== undefined) provided.location = changes.location;

	if (changes.date !== undefined) provided.date = changes.date;

	if (changes.startTime !== undefined) provided.startTime = changes.startTime;

	if (changes.endTime !== undefined) provided.endTime = changes.endTime;

	if (changes.spotsTotal !== undefined) provided.spotsTotal = changes.spotsTotal;

	return provided;
}

async function assertSpotsCoverConfirmedSignups(
	ctx: MutationCtx,
	eventId: Id<"events">,
	spotsTotal: number,
) {
	assertValidSpotsTotal(spotsTotal);
	const confirmed = await confirmedCount(ctx, eventId);

	if (spotsTotal < confirmed) {
		throw new ConvexError(
			`${confirmed} students are already confirmed; remove some before lowering total spots to ${spotsTotal}`,
		);
	}
}

async function assertSignupsFitNewHours(
	ctx: MutationCtx,
	eventId: Id<"events">,
	hours: { startTime: string; endTime: string },
) {
	if (hours.endTime <= hours.startTime) {
		throw new ConvexError("Event end time must be after start time");
	}

	const signups = await ctx.db
		.query("signups")
		.withIndex("by_event_id", (q) => q.eq("eventId", eventId))
		.collect();

	const stranded = signups.filter((signup) =>
		signup.timeslots.some(
			(slot) => slot.startTime < hours.startTime || slot.endTime > hours.endTime,
		),
	).length;

	if (stranded > 0) {
		throw new ConvexError(
			`${stranded} ${stranded === 1 ? "signup falls" : "signups fall"} outside ${hours.startTime}-${hours.endTime}; remove those students or keep their slots inside the new hours`,
		);
	}
}

export const deleteEvent = mutation({
	args: {
		eventId: v.id("events"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user: manager } = await requireEventManager(ctx);

		const event = await ctx.db.get("events", args.eventId);

		if (!event) {
			throw new ConvexError("Event not found");
		}

		await retract(ctx, "eventChanged", args.eventId);
		await notify(ctx, await signedUpStudents(ctx, args.eventId), {
			kind: "eventCancelled",
			subject: args.eventId,
			title: "Event cancelled",
			body: `${event.title} on ${eventDay(event.date)}`,
			url: "/student/events",
		});

		const signups = await ctx.db
			.query("signups")
			.withIndex("by_event_id", (q) => q.eq("eventId", args.eventId))
			.collect();

		await Promise.all(signups.map((s) => removeSignup(ctx, s)));
		await ctx.db.delete("events", args.eventId);
		await recordFeatureUse(ctx, manager._id, "event_deleted", { event_id: args.eventId, signup_count: signups.length });

		return null;
	},
});

export const removeStudentFromEvent = mutation({
	args: {
		eventId: v.id("events"),
		studentId: v.id("users"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user: manager } = await requireEventManager(ctx);

		const event = await ctx.db.get("events", args.eventId);

		if (!event) {
			throw new ConvexError("Event not found");
		}

		const signup = await ctx.db
			.query("signups")
			.withIndex("by_event_and_student", (q) =>
				q.eq("eventId", args.eventId).eq("studentId", args.studentId),
			)
			.unique();

		if (!signup) {
			throw new ConvexError("Signup not found for this student and event");
		}

		await removeSignup(ctx, signup);
		await syncOpenSpots(ctx, args.eventId);
		await tellStudentAboutSignup(ctx, "signupRemoved", signup, event);
		await recordFeatureUse(ctx, manager._id, "student_removed_from_event", { event_id: args.eventId });

		return null;
	},
});
