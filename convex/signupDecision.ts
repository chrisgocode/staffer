import type { Doc } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { confirmedCount, syncOpenSpots } from "./eventCapacity";
import { retract, tellStudentAboutSignup } from "./inbox";

export async function applySignupDecision(
	ctx: MutationCtx,
	signup: Doc<"signups">,
	event: Doc<"events">,
	status: Doc<"signups">["status"],
) {
	if (status === "SCHEDULED" && signup.status !== status && (await confirmedCount(ctx, event._id)) >= event.spotsTotal) {
		return "full";
	}

	await ctx.db.patch("signups", signup._id, { status });
	await syncOpenSpots(ctx, event._id);

	if (signup.status === "PENDING" && status === "SCHEDULED") {
		await tellStudentAboutSignup(ctx, "signupApproved", signup, event);
	} else if (signup.status === "SCHEDULED" && status === "PENDING") {
		await retract(ctx, "signupApproved", signup._id);
	}

	return "ok";
}

export async function removeSignup(ctx: MutationCtx, signup: Doc<"signups">) {
	await retract(ctx, "signupApproved", signup._id);
	await ctx.db.delete("signups", signup._id);
}
