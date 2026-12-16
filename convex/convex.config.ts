import posthog from "@posthog/convex/events-only/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
	env: {
		E2E_GOOGLE_ISSUER: v.optional(v.string()),
		E2E_TEST: v.optional(v.string()),
		HTTP_API_KEY: v.optional(v.string()),
		POSTHOG_PROJECT_TOKEN: v.optional(v.string()),
		POSTHOG_HOST: v.optional(v.string()),
		PREVIEW_DEMO_ACCOUNTS: v.optional(v.string()),
		PREVIEW_OAUTH_CALLBACK_URL: v.optional(v.string()),
		PREVIEW_OAUTH_STATE: v.optional(v.string()),
		PREVIEW_OAUTH_STATE_SECRET: v.optional(v.string()),
		VAPID_PRIVATE_KEY: v.optional(v.string()),
		VAPID_PUBLIC_KEY: v.optional(v.string()),
		VAPID_SUBJECT: v.optional(v.string()),
	},
});

app.use(posthog, {
	env: {
		POSTHOG_PROJECT_TOKEN: app.env.POSTHOG_PROJECT_TOKEN,
		POSTHOG_HOST: app.env.POSTHOG_HOST,
	},
});

export default app;
