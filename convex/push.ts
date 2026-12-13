import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, type MutationCtx, query, type QueryCtx } from "./_generated/server";
import { requireActiveUser } from "./permissions";

export const UNDO_WINDOW_MS = 15_000;

const device = v.object({ endpoint: v.string(), p256dh: v.string(), auth: v.string() });

export const pushMessage = v.object({ title: v.string(), body: v.string(), url: v.string(), tag: v.string() });

async function devicesOf(ctx: QueryCtx, userId: Id<"users">) {
	return await ctx.db.query("pushSubscriptions").withIndex("by_user", (q) => q.eq("userId", userId)).collect();
}

async function deviceAt(ctx: QueryCtx, endpoint: string) {
	return await ctx.db.query("pushSubscriptions").withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint)).unique();
}

export async function queuePush(ctx: MutationCtx, notificationId: Id<"notifications">) {
	const notification = await ctx.db.get("notifications", notificationId);

	if (!notification || (await devicesOf(ctx, notification.userId)).length === 0) return;

	await ctx.scheduler.runAfter(UNDO_WINDOW_MS, internal.pushNode.deliver, { notificationId, createdAt: notification.createdAt });
}

export const publicKey = query({
	args: {},
	returns: v.union(v.string(), v.null()),
	handler: () => process.env.VAPID_PUBLIC_KEY ?? null,
});

export const subscribe = mutation({
	args: { endpoint: v.string(), keys: v.object({ p256dh: v.string(), auth: v.string() }) },
	returns: v.null(),
	handler: async (ctx, { endpoint, keys }) => {
		const { user } = await requireActiveUser(ctx);
		const existing = await deviceAt(ctx, endpoint);

		if (existing) await ctx.db.patch("pushSubscriptions", existing._id, { userId: user._id, ...keys });
		else await ctx.db.insert("pushSubscriptions", { userId: user._id, endpoint, ...keys, createdAt: Date.now() });

		return null;
	},
});

export const unsubscribe = mutation({
	args: { endpoint: v.string() },
	returns: v.null(),
	handler: async (ctx, { endpoint }) => {
		const { user } = await requireActiveUser(ctx);
		const existing = await deviceAt(ctx, endpoint);

		if (existing?.userId === user._id) await ctx.db.delete("pushSubscriptions", existing._id);

		return null;
	},
});

export const sendTest = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);

		if ((await devicesOf(ctx, user._id)).length === 0) throw new ConvexError("Turn on notifications on this device first");

		await ctx.scheduler.runAfter(0, internal.pushNode.sendTest, { userId: user._id });

		return null;
	},
});

export const due = internalQuery({
	args: { notificationId: v.id("notifications"), createdAt: v.number() },
	returns: v.union(v.null(), v.object({ message: pushMessage, devices: v.array(device) })),
	handler: async (ctx, { notificationId, createdAt }) => {
		const notification = await ctx.db.get("notifications", notificationId);

		if (notification?.createdAt !== createdAt || notification.readAt !== undefined) return null;

		const { title, body, url, kind, subject, userId } = notification;
		const devices = await devicesOf(ctx, userId);

		return { message: { title, body, url, tag: `${kind}:${subject}` }, devices: devices.map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth })) };
	},
});

export const devicesFor = internalQuery({
	args: { userId: v.id("users") },
	returns: v.array(device),
	handler: async (ctx, { userId }) => (await devicesOf(ctx, userId)).map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth })),
});

export const forgetDevice = internalMutation({
	args: { endpoint: v.string() },
	returns: v.null(),
	handler: async (ctx, { endpoint }) => {
		const existing = await deviceAt(ctx, endpoint);

		if (existing) await ctx.db.delete("pushSubscriptions", existing._id);

		return null;
	},
});
