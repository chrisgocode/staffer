import { ConvexError, v } from "convex/values";
import { eventPhase } from "../lib/event-phase";
import { dateInNewYork } from "../lib/read-only-schedule";
import {
	type Timeslot,
	sortTimeslots,
	timeslotsOverlap,
} from "../lib/timeslots";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { assertTime } from "./dateTimeFormat";
import { assertHasOpenSpot, syncOpenSpots } from "./eventCapacity";
import {
	getActiveIdentity,
	isEventManager,
	requireEventManager,
	requireStudent,
} from "./permissions";

/**
 * Students can't sign up for, edit or cancel a signup on an event that has
 * already happened. Managers are exempt: they may still confirm, unconfirm and
 * remove signups afterwards, to correct attendance records.
 */
function assertEventNotPast(event: { date: string }) {
	// Events are dated in New York; the server clock is UTC.
	if (eventPhase(event, dateInNewYork()) === "past") {
		throw new ConvexError("This event has already happened");
	}
}

/** A signup holds one slot, or two for a student with a break between classes. */
const MAX_TIMESLOTS = 2;

const timeslotsArg = v.array(
	v.object({ startTime: v.string(), endTime: v.string() }),
);

/**
 * Checks the slots a student picked for an event and returns them in time
 * order. Each slot must be a valid HH:MM range inside the event's hours, and
 * the slots must not overlap.
 */
function validateTimeslots(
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

		// Validate time slot is within event duration
		if (slot.startTime < event.startTime || slot.endTime > event.endTime) {
			throw new Error("Time slot must be within event duration");
		}

		if (slot.startTime >= slot.endTime) {
			throw new Error("Time slot start must be before end time");
		}
	}

	if (timeslotsOverlap(timeslots)) {
		throw new ConvexError("Time slots must not overlap");
	}

	return sortTimeslots(timeslots);
}

/** Sign up for an event */
export const signupForEvent = mutation({
	args: {
		eventId: v.id("events"),
		timeslots: timeslotsArg,
	},
	returns: v.id("signups"),
	handler: async (ctx, args) => {
		const { user } = await requireStudent(ctx);
		const userId = user._id;

		// Check if event exists
		const event = await ctx.db.get("events", args.eventId);

		if (!event) {
			throw new Error("Event not found");
		}

		assertEventNotPast(event);

		const timeslots = validateTimeslots(event, args.timeslots);

		// Check for existing signup for this event by this user
		const existingSignup = await ctx.db
			.query("signups")
			.withIndex("by_event_and_student", (q) =>
				q.eq("eventId", args.eventId).eq("studentId", userId),
			)
			.unique();

		if (existingSignup) {
			throw new Error("You have already signed up for this event");
		}

		// Create the signup
		return await ctx.db.insert("signups", {
			eventId: args.eventId,
			studentId: userId,
			studentName: user.name,
			studentEmail: user.email,
			status: "PENDING",
			timeslots,
		});
	},
});

/** Replace a signup's time slots */
export const editSignupEvent = mutation({
	args: {
		signupId: v.id("signups"),
		timeslots: timeslotsArg,
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user } = await requireStudent(ctx);
		const userId = user._id;

		// Get the signup
		const signup = await ctx.db.get("signups", args.signupId);

		if (!signup) {
			throw new Error("Signup not found");
		}

		// Check if user owns this signup
		if (signup.studentId !== userId) {
			throw new Error("You can only edit your own signups");
		}

		// Get the event to validate time slots
		const event = await ctx.db.get("events", signup.eventId);

		if (!event) {
			throw new Error("Event not found");
		}

		assertEventNotPast(event);

		const timeslots = validateTimeslots(event, args.timeslots);

		// Update the signup with new time slots; reset status to PENDING
		await ctx.db.patch("signups", args.signupId, {
			timeslots,
			status: "PENDING",
		});

		// A confirmed signup going back to PENDING releases the spot it held.
		await syncOpenSpots(ctx, event._id);

		return null;
	},
});

/** Cancel signup for an event */
export const cancelSignup = mutation({
	args: {
		signupId: v.id("signups"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const { user } = await requireStudent(ctx);
		const userId = user._id;

		// Get the signup
		const signup = await ctx.db.get("signups", args.signupId);

		if (!signup) {
			throw new Error("Signup not found");
		}

		// Check if user owns this signup
		if (signup.studentId !== userId) {
			throw new Error("You can only cancel your own signups");
		}

		// A signup whose event is gone has nothing left to protect, so it can
		// still be cancelled.
		const event = await ctx.db.get("events", signup.eventId);

		if (event) assertEventNotPast(event);

		await ctx.db.delete("signups", args.signupId);
		await syncOpenSpots(ctx, signup.eventId);

		return null;
	},
});

/** Get signups for a specific event */
export const getEventSignups = query({
	args: {
		eventId: v.id("events"),
	},
	returns: v.array(
		v.object({
			_id: v.id("signups"),
			_creationTime: v.number(),
			eventId: v.id("events"),
			studentId: v.id("users"),
			studentName: v.string(),
			studentEmail: v.string(),
			studentImageUrl: v.optional(v.string()),
			status: v.union(v.literal("PENDING"), v.literal("SCHEDULED")),
			timeslots: v.array(
				v.object({ startTime: v.string(), endTime: v.string() }),
			),
		}),
	),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity) return [];
		const userId = identity.user._id;

		const event = await ctx.db.get("events", args.eventId);

		if (!event) {
			throw new Error("Event not found");
		}

		// Only admins, event managers, and event creators can see all signups
		const hasEventManagerAccess = await isEventManager(ctx);

		if (!hasEventManagerAccess && event.createdBy !== userId) {
			throw new Error("You are not authorized to view signups for this event");
		}

		// Get all signups for the event
		const signups = await ctx.db
			.query("signups")
			.withIndex("by_event_id", (q) => q.eq("eventId", args.eventId))
			.collect();

		// this will collect all imageUrls for each user
		const enrichedSignups = await Promise.all(
			signups.map(async (signup) => {
				const student = await ctx.db.get("users", signup.studentId);
				let studentImageUrl: string | undefined;

				if (student) {
					if (student.imageId) {
						studentImageUrl =
							(await ctx.storage.getUrl(student.imageId)) ?? undefined;
					} else if (student.image) {
						studentImageUrl = student.image;
					}
				}

				return {
					...signup,
					studentImageUrl,
				};
			}),
		);

		return enrichedSignups;
	},
});

/** Get signups for multiple events (Admin or event creator only) - batch query */
export const getEventSignupsBatch = query({
	args: {
		eventIds: v.array(v.id("events")),
	},
	returns: v.record(
		v.id("events"),
		v.array(
			v.object({
				_id: v.id("signups"),
				_creationTime: v.number(),
				eventId: v.id("events"),
				studentId: v.id("users"),
				studentName: v.string(),
				studentEmail: v.string(),
				studentImageUrl: v.optional(v.string()),
				status: v.union(v.literal("PENDING"), v.literal("SCHEDULED")),
				timeslots: v.array(
					v.object({ startTime: v.string(), endTime: v.string() }),
				),
			}),
		),
	),
	handler: async (ctx, args) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity) return {};
		const userId = identity.user._id;

		const result: Record<
			Id<"events">,
			Array<{
				_id: Id<"signups">;
				_creationTime: number;
				eventId: Id<"events">;
				studentId: Id<"users">;
				studentName: string;
				studentEmail: string;
				studentImageUrl?: string;
				status: "PENDING" | "SCHEDULED";
				timeslots: Array<{ startTime: string; endTime: string }>;
			}>
		> = {};

		// Check if user has event manager access (admin or canManageEvents)
		const hasEventManagerAccess = await isEventManager(ctx);

		// Fetch signups for each event
		for (const eventId of args.eventIds) {
			const event = await ctx.db.get("events", eventId);

			if (!event) {
				continue;
			}

			// Only admins, event managers, and event creators can see all signups
			if (!hasEventManagerAccess && event.createdBy !== userId) {
				continue;
			}

			const signups = await ctx.db
				.query("signups")
				.withIndex("by_event_id", (q) => q.eq("eventId", eventId))
				.collect();

			// Enrich signups with image URLs
			const enrichedSignups = await Promise.all(
				signups.map(async (signup) => {
					const student = await ctx.db.get("users", signup.studentId);
					let studentImageUrl: string | undefined;

					if (student) {
						if (student.imageId) {
							studentImageUrl =
								(await ctx.storage.getUrl(student.imageId)) ?? undefined;
						} else if (student.image) {
							studentImageUrl = student.image;
						}
					}

					return {
						...signup,
						studentImageUrl,
					};
				}),
			);

			result[eventId] = enrichedSignups;
		}

		return result;
	},
});

/** Get public signups for a specific event (visible to any authenticated user) */
export const getPublicEventSignups = query({
	args: {
		eventId: v.id("events"),
	},
	returns: v.array(
		v.object({
			_id: v.id("signups"),
			_creationTime: v.number(),
			eventId: v.id("events"),
			studentId: v.id("users"),
			studentName: v.string(),
			studentImageUrl: v.optional(v.string()),
			status: v.union(v.literal("PENDING"), v.literal("SCHEDULED")),
			timeslots: v.array(
				v.object({ startTime: v.string(), endTime: v.string() }),
			),
		}),
	),
	handler: async (ctx, args) => {
		if (!(await getActiveIdentity(ctx))) return [];

		// Return minimal, non-sensitive signup details for roster display
		const signups = await ctx.db
			.query("signups")
			.withIndex("by_event_id", (q) => q.eq("eventId", args.eventId))
			.collect();

		// this will collect all imageUrls for each user
		const enrichedSignups = await Promise.all(
			signups.map(async (signup) => {
				const student = await ctx.db.get("users", signup.studentId);
				let studentImageUrl: string | undefined;

				if (student) {
					if (student.imageId) {
						studentImageUrl =
							(await ctx.storage.getUrl(student.imageId)) ?? undefined;
					} else if (student.image) {
						studentImageUrl = student.image;
					}
				}

				return {
					_id: signup._id,
					_creationTime: signup._creationTime,
					eventId: signup.eventId,
					studentId: signup.studentId,
					studentName: signup.studentName,
					status: signup.status,
					timeslots: signup.timeslots,
					studentImageUrl,
				};
			}),
		);

		return enrichedSignups;
	},
});

/** Get public signups for multiple events (batch query) */
export const getPublicEventSignupsBatch = query({
	args: {
		eventIds: v.array(v.id("events")),
	},
	returns: v.record(
		v.id("events"),
		v.array(
			v.object({
				_id: v.id("signups"),
				_creationTime: v.number(),
				eventId: v.id("events"),
				studentId: v.id("users"),
				studentName: v.string(),
				studentImageUrl: v.optional(v.string()),
				status: v.union(v.literal("PENDING"), v.literal("SCHEDULED")),
				timeslots: v.array(
					v.object({ startTime: v.string(), endTime: v.string() }),
				),
			}),
		),
	),
	handler: async (ctx, args) => {
		if (!(await getActiveIdentity(ctx))) return {};

		const result: Record<
			Id<"events">,
			Array<{
				_id: Id<"signups">;
				_creationTime: number;
				eventId: Id<"events">;
				studentId: Id<"users">;
				studentName: string;
				studentImageUrl?: string;
				status: "PENDING" | "SCHEDULED";
				timeslots: Array<{ startTime: string; endTime: string }>;
			}>
		> = {};

		// Fetch signups for each event
		for (const eventId of args.eventIds) {
			const signups = await ctx.db
				.query("signups")
				.withIndex("by_event_id", (q) => q.eq("eventId", eventId))
				.collect();

			// Enrich signups with image URLs
			const enrichedSignups = await Promise.all(
				signups.map(async (signup) => {
					const student = await ctx.db.get("users", signup.studentId);
					let studentImageUrl: string | undefined;

					if (student) {
						if (student.imageId) {
							studentImageUrl =
								(await ctx.storage.getUrl(student.imageId)) ?? undefined;
						} else if (student.image) {
							studentImageUrl = student.image;
						}
					}

					return {
						_id: signup._id,
						_creationTime: signup._creationTime,
						eventId: signup.eventId,
						studentId: signup.studentId,
						studentName: signup.studentName,
						status: signup.status,
						timeslots: signup.timeslots,
						studentImageUrl,
					};
				}),
			);

			result[eventId] = enrichedSignups;
		}

		return result;
	},
});

/** Get user's signups */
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

		// Get all signups for the user
		const signups = await ctx.db
			.query("signups")
			.withIndex("by_student_id", (q) => q.eq("studentId", userId))
			.collect();

		// Get event details for each signup, filtering out signups for non-existent events
		const signupsWithEvents = await Promise.all(
			signups.map(async (signup) => {
				const event = await ctx.db.get("events", signup.eventId);

				if (!event) {
					// Return null for signups with non-existent events
					return null;
				}

				return {
					...signup,
					eventTitle: event.title,
					eventLocation: event.location,
					eventStartTime: event.startTime,
					eventEndTime: event.endTime,
				};
			}),
		);

		// Filter out null values (signups for non-existent events)
		return signupsWithEvents.filter((signup) => signup !== null);
	},
});

/** Get pending signup counts for a list of events (Admin or Event Manager) */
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

/** Check if user is signed up for an event */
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

		// Check if user has signed up for this event
		const signup = await ctx.db
			.query("signups")
			.withIndex("by_event_and_student", (q) =>
				q.eq("eventId", args.eventId).eq("studentId", userId),
			)
			.unique();

		return signup;
	},
});

/** Confirm signup (Admin or Event Manager) */
export const confirmSignup = mutation({
	args: {
		signupId: v.id("signups"),
		confirmed: v.boolean(),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireEventManager(ctx);

		// Check if signup exists
		const signup = await ctx.db.get("signups", args.signupId);

		if (!signup) {
			throw new Error("Signup not found");
		}

		const event = await ctx.db.get("events", signup.eventId);

		if (!event) {
			throw new Error("Event not found");
		}

		// Managers may confirm or unconfirm after the event date has passed.
		if (signup.status !== "SCHEDULED" && args.confirmed) {
			await assertHasOpenSpot(ctx, event);
		}

		await ctx.db.patch("signups", args.signupId, {
			status: args.confirmed ? "SCHEDULED" : "PENDING",
		});
		await syncOpenSpots(ctx, signup.eventId);

		return null;
	},
});

/** Delete signup (Admin or Event Manager) */
export const deleteSignup = mutation({
	args: {
		signupId: v.id("signups"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireEventManager(ctx);

		// Check if signup exists
		const signup = await ctx.db.get("signups", args.signupId);

		if (!signup) {
			throw new Error("Signup not found");
		}

		await ctx.db.delete("signups", args.signupId);
		await syncOpenSpots(ctx, signup.eventId);

		return null;
	},
});
