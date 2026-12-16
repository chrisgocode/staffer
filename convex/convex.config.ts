import posthog from "@posthog/convex/events-only/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
	env: {
		POSTHOG_PROJECT_TOKEN: v.optional(v.string()),
		POSTHOG_HOST: v.optional(v.string()),
	},
});

app.use(posthog, {
	env: {
		POSTHOG_PROJECT_TOKEN: app.env.POSTHOG_PROJECT_TOKEN,
		POSTHOG_HOST: app.env.POSTHOG_HOST,
	},
});

export default app;
