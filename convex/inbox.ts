import { ConvexError, v } from "convex/values";
import { formatTimeRange } from "../lib/date-utils";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx, query } from "./_generated/server";
import { getUserAccess, requireActiveUser } from "./permissions";
import { queuePush } from "./push";
import { notificationKind } from "./schema";
import { recordFeatureUse } from "./analytics";

type Notification = Doc<"notifications">;

export type Message = Pick<Notification, "kind" | "subject" | "title" | "body" | "url">;

const INBOX_SIZE = 50;

const UNREAD_CAP = 99;

export function eventDay(date: string) {
	return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
		weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
	});
}

export function eventWhen(event: Doc<"events">) {
	return `${eventDay(event.date)}, ${formatTimeRange(event.startTime, event.endTime)}`;
}

export async function notify(ctx: MutationCtx, userIds: Id<"users">[], message: Message) {
	const unread = await ctx.db.query("notifications")
		.withIndex("by_kind_and_subject", (q) => q.eq("kind", message.kind).eq("subject", message.subject))
		.collect();

	for (const userId of new Set(userIds)) {
		const waiting = unread.find((item) => item.userId === userId && item.readAt === undefined);

		const notificationId = waiting?._id ?? await ctx.db.insert("notifications", { userId, ...message, createdAt: Date.now() });

		if (waiting) await ctx.db.patch("notifications", waiting._id, { ...message, createdAt: Date.now() });

		await queuePush(ctx, notificationId);
	}
}

export async function retract(ctx: MutationCtx, kind: Notification["kind"], subject: string) {
	const sent = await ctx.db.query("notifications")
		.withIndex("by_kind_and_subject", (q) => q.eq("kind", kind).eq("subject", subject))
		.collect();

	await Promise.all(sent.map((item) => ctx.db.delete("notifications", item._id)));
}

export async function eventManagerIds(ctx: MutationCtx) {
	const users = await ctx.db.query("users").collect();
	const access = await Promise.all(users.map(async (user) => ({ user, access: await getUserAccess(ctx, user) })));

	return access.flatMap(({ user, access: granted }) =>
		granted?.status === "ACTIVE" && (granted.role === "ADMIN" || granted.canManageEvents) ? [user._id] : []);
}

export async function signedUpStudents(ctx: MutationCtx, eventId: Id<"events">) {
	const signups = await ctx.db.query("signups").withIndex("by_event_id", (q) => q.eq("eventId", eventId)).collect();

	return signups.map((signup) => signup.studentId);
}

const signupTitles = {
	signupApproved: "Signup approved",
	signupRejected: "Signup not approved",
	signupRemoved: "Removed from an event",
} as const;

export async function tellStudentAboutSignup(
	ctx: MutationCtx,
	kind: keyof typeof signupTitles,
	signup: Doc<"signups">,
	event: Doc<"events">,
) {
	await notify(ctx, [signup.studentId], {
		kind,
		subject: signup._id,
		title: signupTitles[kind],
		body: `${event.title} on ${eventDay(event.date)}`,
		url: `/student/events?event=${event._id}`,
	});
}

const item = v.object({
	_id: v.id("notifications"),
	kind: notificationKind,
	title: v.string(),
	body: v.string(),
	url: v.string(),
	read: v.boolean(),
	createdAt: v.number(),
});

export const list = query({
	args: {},
	returns: v.array(item),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);

		const items = await ctx.db.query("notifications")
			.withIndex("by_user_and_created", (q) => q.eq("userId", user._id))
			.order("desc")
			.take(INBOX_SIZE);

		return items.map(({ _id, kind, title, body, url, readAt, createdAt }) => ({
			_id, kind, title, body, url, read: readAt !== undefined, createdAt,
		}));
	},
});

export const unreadCount = query({
	args: {},
	returns: v.number(),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);

		const unread = await ctx.db.query("notifications")
			.withIndex("by_user_and_read", (q) => q.eq("userId", user._id).eq("readAt", undefined))
			.take(UNREAD_CAP + 1);

		return unread.length;
	},
});

export const markRead = mutation({
	args: { notificationId: v.id("notifications") },
	returns: v.null(),
	handler: async (ctx, { notificationId }) => {
		const { user } = await requireActiveUser(ctx);
		const notification = await ctx.db.get("notifications", notificationId);

		if (notification?.userId !== user._id) throw new ConvexError("Notification not found");

		if (notification.readAt === undefined) {
			await ctx.db.patch("notifications", notificationId, { readAt: Date.now() });
			await recordFeatureUse(ctx, user._id, "notification_opened", { kind: notification.kind });
		}

		return null;
	},
});

export const markAllRead = mutation({
	args: {},
	returns: v.null(),
	handler: async (ctx) => {
		const { user } = await requireActiveUser(ctx);

		const unread = await ctx.db.query("notifications")
			.withIndex("by_user_and_read", (q) => q.eq("userId", user._id).eq("readAt", undefined))
			.collect();

		const readAt = Date.now();

		await Promise.all(unread.map((notification) => ctx.db.patch("notifications", notification._id, { readAt })));

		return null;
	},
});
