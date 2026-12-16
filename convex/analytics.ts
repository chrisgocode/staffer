import { PostHog } from "@posthog/convex";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

type FeatureUse =
	| "signup_requested"
	| "signup_cancelled"
	| "coverage_requested"
	| "coverage_offered"
	| "class_schedule_uploaded"
	| "calendar_feed_created"
	| "calendar_feed_subscribed"
	| "push_notifications_enabled"
	| "event_created"
	| "signups_approved"
	| "coverage_approved"
	| "staff_schedule_published"
	| "access_granted";

export async function recordFeatureUse(
	ctx: Pick<MutationCtx, "scheduler">,
	userId: Id<"users">,
	event: FeatureUse,
	properties: Record<string, string | number> = {},
) {
	if (!process.env.POSTHOG_PROJECT_TOKEN) return;

	await new PostHog(components.posthog).capture(ctx, { distinctId: userId, event, properties });
}
