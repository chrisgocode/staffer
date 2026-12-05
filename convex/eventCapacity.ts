import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

/** How many of an event's signups are confirmed (SCHEDULED). */
export async function confirmedCount(ctx: MutationCtx, eventId: Id<"events">) {
	const signups = await ctx.db
		.query("signups")
		.withIndex("by_event_id", (q) => q.eq("eventId", eventId))
		.collect();

	return signups.filter((signup) => signup.status === "SCHEDULED").length;
}

/**
 * Rewrites an event's open spots from its confirmed signups. Every mutation
 * that changes a signup's status calls this instead of adjusting the stored
 * count by one, so the count can never drift from the signups themselves.
 */
export async function syncOpenSpots(ctx: MutationCtx, eventId: Id<"events">) {
	const event = await ctx.db.get("events", eventId);

	if (!event) return;
	const confirmed = await confirmedCount(ctx, eventId);
	await ctx.db.patch("events", eventId, {
		spotsAvailable: Math.max(0, event.spotsTotal - confirmed),
	});
}

/** Throws when an event has no room left for another confirmed signup. */
export async function assertHasOpenSpot(
	ctx: MutationCtx,
	event: { _id: Id<"events">; spotsTotal: number },
) {
	if ((await confirmedCount(ctx, event._id)) >= event.spotsTotal) {
		throw new ConvexError("This event is full");
	}
}
