"use node";

import { v } from "convex/values";
import { generateVAPIDKeys, sendNotification, WebPushError } from "web-push";
import { internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";
import { message } from "./push";

export const ensureKeys = action({
	args: {},
	returns: v.string(),
	handler: async (ctx): Promise<string> => {
		const keys = generateVAPIDKeys();

		return await ctx.runMutation(internal.push.storeKeys, keys);
	},
});

export const deliver = internalAction({
	args: message,
	returns: v.null(),
	handler: async (ctx, { userId, ...content }) => {
		const { keys, devices } = await ctx.runQuery(internal.push.deliveryFor, { userId });

		if (!keys) return null;

		const vapidDetails = { subject: "mailto:noreply@nc-staffer.com", ...keys };

		await Promise.all(devices.map(async ({ endpoint, p256dh, auth }) => {
			try {
				const result = await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(content), {
					vapidDetails, TTL: 3600, urgency: "high",
				});

				console.info("push sent", new URL(endpoint).host, result.statusCode, Date.now() - content.sentAt, "ms");
			} catch (error) {
				const gone = error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410);

				console.info("push failed", new URL(endpoint).host, error instanceof WebPushError ? error.statusCode : String(error));

				if (gone) await ctx.runMutation(internal.push.forgetDevice, { endpoint });
			}
		}));

		return null;
	},
});
