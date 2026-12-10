import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

export async function confirmedCount(ctx: MutationCtx, eventId: Id<"events">) {
	const signups = await ctx.db
		.query("signups")
		.withIndex("by_event_id", (q) => q.eq("eventId", eventId))
		.collect();

	return signups.filter((signup) => signup.status === "SCHEDULED").length;
}

export async function syncOpenSpots(ctx: MutationCtx, eventId: Id<"events">) {
	const event = await ctx.db.get("events", eventId);

	if (!event) return;
	const confirmed = await confirmedCount(ctx, eventId);
	await ctx.db.patch("events", eventId, {
		spotsAvailable: Math.max(0, event.spotsTotal - confirmed),
	});
}

export async function assertHasOpenSpot(
	ctx: MutationCtx,
	event: { _id: Id<"events">; spotsTotal: number },
) {
	if ((await confirmedCount(ctx, event._id)) >= event.spotsTotal) {
		throw new ConvexError("This event is full");
	}
}
