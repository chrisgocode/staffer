import { ConvexError, v } from "convex/values";
import { dateInNewYork } from "../lib/read-only-schedule";
import { mutation, query } from "./_generated/server";
import { assertDate, assertTime } from "./dateTimeFormat";
import { confirmedCount, syncOpenSpots } from "./eventCapacity";
import { getActiveIdentity, requireEventManager } from "./permissions";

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

// Get all events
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
		// Events are dated in New York; the server clock is UTC.
		const events = await ctx.db
			.query("events")
			.withIndex("by_date", (q) => q.gte("date", dateInNewYork()))
			.order("asc")
			.collect();

		return events;
	},
});

// Get events by date range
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

// Create a new event (Admin or Event Manager)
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
			throw new Error("Event end time must be after start time");
		}
		assertValidSpotsTotal(args.spotsTotal);

		return await ctx.db.insert("events", {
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
	},
});

// Update an event (Admin or Event Manager)
export const updateEvent = mutation({
	args: {
		eventId: v.id("events"),
		title: v.optional(v.string()),
		description: v.optional(v.string()),
		location: v.optional(v.string()),
		date: v.optional(v.string()),
		startTime: v.optional(v.string()),
		endTime: v.optional(v.string()),
		spotsTotal: v.optional(v.number()),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireEventManager(ctx);

		// Fetch existing event to validate time changes
		const existingEvent = await ctx.db.get("events", args.eventId);
		if (!existingEvent) {
			throw new Error("Event not found");
		}

		const updateData: Partial<{
			title: string;
			description: string | undefined;
			location: string;
			date: string;
			startTime: string;
			endTime: string;
			spotsTotal: number;
			spotsAvailable: number;
			updatedAt: number;
		}> = {
			updatedAt: Date.now(),
		};

		if (args.date !== undefined) assertDate(args.date);
		if (args.startTime !== undefined) assertTime(args.startTime);
		if (args.endTime !== undefined) assertTime(args.endTime);

		if (args.title !== undefined) updateData.title = args.title;
		if (args.description !== undefined)
			updateData.description = args.description;
		if (args.location !== undefined) updateData.location = args.location;
		if (args.date !== undefined) updateData.date = args.date;
		if (args.startTime !== undefined) updateData.startTime = args.startTime;
		if (args.endTime !== undefined) updateData.endTime = args.endTime;
		if (args.spotsTotal !== undefined) {
			// Derive open spots on the server: a client-computed value goes stale
			// as soon as a signup is confirmed or cancelled while the form is open.
			assertValidSpotsTotal(args.spotsTotal);
			const confirmed = await confirmedCount(ctx, args.eventId);
			if (args.spotsTotal < confirmed) {
				throw new ConvexError(
					`${confirmed} students are already confirmed; remove some before lowering total spots to ${args.spotsTotal}`,
				);
			}
			updateData.spotsTotal = args.spotsTotal;
			updateData.spotsAvailable = args.spotsTotal - confirmed;
		}

		// Validate that endTime is strictly after startTime
		// Check the final state, using updated values if provided or existing values otherwise
		if (args.startTime !== undefined || args.endTime !== undefined) {
			const finalStartTime = args.startTime ?? existingEvent.startTime;
			const finalEndTime = args.endTime ?? existingEvent.endTime;

			if (finalEndTime <= finalStartTime) {
				throw new Error("endTime must be after startTime");
			}

			// Students chose their slots inside the old hours; a slot left
			// outside the new hours would still show in their calendar feed.
			const signups = await ctx.db
				.query("signups")
				.withIndex("by_event_id", (q) => q.eq("eventId", args.eventId))
				.collect();
			const stranded = signups.filter((signup) =>
				signup.timeslots.some(
					(slot) =>
						slot.startTime < finalStartTime || slot.endTime > finalEndTime,
				),
			).length;
			if (stranded > 0) {
				throw new ConvexError(
					`${stranded} ${stranded === 1 ? "signup falls" : "signups fall"} outside ${finalStartTime}-${finalEndTime}; remove those students or keep their slots inside the new hours`,
				);
			}
		}

		await ctx.db.patch("events", args.eventId, updateData);
		return null;
	},
});

// Delete an event (Admin or Event Manager)
export const deleteEvent = mutation({
	args: {
		eventId: v.id("events"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireEventManager(ctx);

		const signups = await ctx.db
			.query("signups")
			.withIndex("by_event_id", (q) => q.eq("eventId", args.eventId))
			.collect();
		await Promise.all(signups.map((s) => ctx.db.delete("signups", s._id)));
		await ctx.db.delete("events", args.eventId);
		return null;
	},
});

// Remove a student from an event (Admin or Event Manager)
export const removeStudentFromEvent = mutation({
	args: {
		eventId: v.id("events"),
		studentId: v.id("users"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireEventManager(ctx);

		// Check if event exists
		const event = await ctx.db.get("events", args.eventId);
		if (!event) {
			throw new Error("Event not found");
		}

		// Check if student is signed up for the event
		const signup = await ctx.db
			.query("signups")
			.withIndex("by_event_and_student", (q) =>
				q.eq("eventId", args.eventId).eq("studentId", args.studentId),
			)
			.unique();
		if (!signup) {
			throw new Error("Signup not found for this student and event");
		}

		await ctx.db.delete("signups", signup._id);
		await syncOpenSpots(ctx, args.eventId);
		return null;
	},
});
