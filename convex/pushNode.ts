"use node";

import { v, type Infer } from "convex/values";
import { sendNotification, WebPushError } from "web-push";
import { internal } from "./_generated/api";
import { type ActionCtx, internalAction } from "./_generated/server";
import { reportError } from "./errorTracking";
import type { pushMessage } from "./push";

type Device = { endpoint: string; p256dh: string; auth: string };

async function sendAll(ctx: ActionCtx, devices: Device[], message: Infer<typeof pushMessage>) {
	const publicKey = process.env.VAPID_PUBLIC_KEY;
	const privateKey = process.env.VAPID_PRIVATE_KEY;

	if (!publicKey || !privateKey) return;

	const vapidDetails = { subject: process.env.VAPID_SUBJECT ?? "mailto:noreply@nc-staffer.com", publicKey, privateKey };

	await Promise.all(devices.map(async ({ endpoint, p256dh, auth }) => {
		try {
			await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), { vapidDetails, TTL: 86_400, urgency: "normal" });
		} catch (error) {
			if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
				await ctx.runMutation(internal.push.forgetDevice, { endpoint });

				return;
			}

			console.error("Push delivery failed", new URL(endpoint).host, error instanceof WebPushError ? error.statusCode : String(error));
			await reportError(ctx, error);
		}
	}));
}

export const deliver = internalAction({
	args: { notificationId: v.id("notifications"), createdAt: v.number() },
	returns: v.null(),
	handler: async (ctx, args) => {
		const due = await ctx.runQuery(internal.push.due, args);

		if (due) await sendAll(ctx, due.devices, due.message);

		return null;
	},
});

export const confirm = internalAction({
	args: { endpoint: v.string(), p256dh: v.string(), auth: v.string() },
	returns: v.null(),
	handler: async (ctx, device) => {
		await sendAll(ctx, [device], { title: "Notifications are on", body: "This device will get signup, schedule and coverage updates.", url: "/", tag: "confirm" });

		return null;
	},
});
