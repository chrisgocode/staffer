import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { normalizeEmail } from "./accessControl";

type Ctx = QueryCtx | MutationCtx;

export type UserAccess = {
	role: "ADMIN" | "STUDENT";
	status: "ACTIVE" | "REVOKED";
	canManageEvents: boolean;
};

export type ActiveIdentity = {
	user: Doc<"users">;
	access: UserAccess & { status: "ACTIVE" };
};

export async function getUserAccess(
	ctx: Ctx,
	user: Doc<"users">,
): Promise<UserAccess | null> {
	const linkedGrant = await ctx.db
		.query("accessGrants")
		.withIndex("by_user", (q) => q.eq("userId", user._id))
		.unique();

	const grant =
		linkedGrant ??
		(await ctx.db
			.query("accessGrants")
			.withIndex("by_email", (q) => q.eq("email", normalizeEmail(user.email)))
			.unique());

	if (!grant) return null;

	return {
		role: grant.role,
		status: grant.status,
		canManageEvents:
			grant.status === "ACTIVE" &&
			grant.role === "STUDENT" &&
			grant.canManageEvents,
	};
}

export async function getActiveIdentity(
	ctx: Ctx,
): Promise<ActiveIdentity | null> {
	const userId = await getAuthUserId(ctx);

	if (!userId) return null;

	const user = await ctx.db.get("users", userId);

	if (!user) return null;

	const access = await getUserAccess(ctx, user);

	if (!access || access.status !== "ACTIVE") return null;

	return { user, access: { ...access, status: access.status } };
}

export async function requireActiveUser(ctx: Ctx): Promise<ActiveIdentity> {
	const identity = await getActiveIdentity(ctx);

	if (!identity) throw new ConvexError("Active access required");

	return identity;
}

export async function requireStudent(ctx: Ctx): Promise<ActiveIdentity> {
	const identity = await requireActiveUser(ctx);

	if (identity.access.role !== "STUDENT") {
		throw new ConvexError("Student access required");
	}

	return identity;
}

export async function requireAdmin(ctx: Ctx): Promise<ActiveIdentity> {
	const identity = await requireActiveUser(ctx);

	if (identity.access.role !== "ADMIN") {
		throw new ConvexError("Admin access required");
	}

	return identity;
}

export async function requireEventManager(ctx: Ctx): Promise<ActiveIdentity> {
	const identity = await requireActiveUser(ctx);

	if (identity.access.role !== "ADMIN" && !identity.access.canManageEvents) {
		throw new ConvexError("Event management access required");
	}

	return identity;
}

export async function isEventManager(ctx: Ctx): Promise<boolean> {
	const identity = await getActiveIdentity(ctx);

	return (
		identity?.access.role === "ADMIN" ||
		identity?.access.canManageEvents === true
	);
}
