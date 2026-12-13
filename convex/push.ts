import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, type MutationCtx, query } from "./_generated/server";
import { requireActiveUser } from "./permissions";

export const message = v.object({
	userId: v.id("users"),
	title: v.string(),
	body: v.string(),
	url: v.string(),
	sentAt: v.number(),
});

export const publicKey = query({
	args: {},
	returns: v.union(v.string(), v.null()),
	handler: async (ctx) => (await ctx.db.query("pushKeys").first())?.publicKey ?? null,
});

export const myDeviceCount = query({
	args: {},
	returns: v.number(),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);

		const devices = await ctx.db.query("pushSubscriptions").withIndex("by_user", (q) => q.eq("userId", user._id)).collect();

		return devices.length;
	},
});

export const subscribe = mutation({
	args: { endpoint: v.string(), keys: v.object({ p256dh: v.string(), auth: v.string() }) },
	returns: v.null(),
	handler: async (ctx, { endpoint, keys }) => {
		const { user } = await requireActiveUser(ctx);

		const existing = await ctx.db.query("pushSubscriptions").withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint)).unique();

		if (existing) await ctx.db.delete("pushSubscriptions", existing._id);

		await ctx.db.insert("pushSubscriptions", { userId: user._id, endpoint, ...keys, createdAt: Date.now() });

		return null;
	},
});

export const unsubscribe = mutation({
	args: { endpoint: v.string() },
	returns: v.null(),
	handler: async (ctx, { endpoint }) => {
		const { user } = await requireActiveUser(ctx);

		const existing = await ctx.db.query("pushSubscriptions").withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint)).unique();

		if (existing?.userId === user._id) await ctx.db.delete("pushSubscriptions", existing._id);

		return null;
	},
});

export const sendTest = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);

		await queuePush(ctx, user._id, { title: "Test notification", body: "Notifications are on for this device.", url: "/student/settings#notifications" });

		return null;
	},
});

export async function queuePush(ctx: MutationCtx, userId: Id<"users">, content: { title: string; body: string; url: string }) {
	const device = await ctx.db.query("pushSubscriptions").withIndex("by_user", (q) => q.eq("userId", userId)).first();

	if (device) await ctx.scheduler.runAfter(0, internal.pushNode.deliver, { userId, ...content, sentAt: Date.now() });
}

export async function queueSignupApproved(ctx: MutationCtx, userId: Id<"users">, event: Doc<"events">) {
	const day = new Date(`${event.date}T12:00:00Z`).toLocaleDateString("en-US", {
		weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
	});

	await queuePush(ctx, userId, {
		title: "Signup approved", body: `${event.title} on ${day}`, url: `/student/events?event=${event._id}`,
	});
}

export const deliveryFor = internalQuery({
	args: { userId: v.id("users") },
	returns: v.object({
		keys: v.union(v.null(), v.object({ publicKey: v.string(), privateKey: v.string() })),
		devices: v.array(v.object({ endpoint: v.string(), p256dh: v.string(), auth: v.string() })),
	}),
	handler: async (ctx, { userId }) => {
		const keys = await ctx.db.query("pushKeys").first();
		const devices = await ctx.db.query("pushSubscriptions").withIndex("by_user", (q) => q.eq("userId", userId)).collect();

		return {
			keys: keys && { publicKey: keys.publicKey, privateKey: keys.privateKey },
			devices: devices.map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth })),
		};
	},
});

export const storeKeys = internalMutation({
	args: { publicKey: v.string(), privateKey: v.string() },
	returns: v.string(),
	handler: async (ctx, keys) => {
		const existing = await ctx.db.query("pushKeys").first();

		if (existing) return existing.publicKey;

		await ctx.db.insert("pushKeys", keys);

		return keys.publicKey;
	},
});

export const forgetDevice = internalMutation({
	args: { endpoint: v.string() },
	returns: v.null(),
	handler: async (ctx, { endpoint }) => {
		const existing = await ctx.db.query("pushSubscriptions").withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint)).unique();

		if (existing) await ctx.db.delete("pushSubscriptions", existing._id);

		return null;
	},
});
