import { PostHog } from "@posthog/convex";
import { components } from "./_generated/api";
import type { ActionCtx } from "./_generated/server";

export async function reportError(
	ctx: Pick<ActionCtx, "scheduler">,
	cause: unknown,
	distinctId?: string,
) {
	if (!process.env.POSTHOG_PROJECT_TOKEN) return;

	await new PostHog(components.posthog).captureException(ctx, { error: cause, distinctId });
}
