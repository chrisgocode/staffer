import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { type MutationCtx, mutation, query } from "./_generated/server";
import { normalizeEmail } from "./accessControl";
import { saveGrant } from "./grantLifecycle";
import { getActiveIdentity, requireAdmin } from "./permissions";

const roleValidator = v.union(v.literal("ADMIN"), v.literal("STUDENT"));

async function assertNotLastAdmin(
	ctx: MutationCtx,
	grant: Doc<"accessGrants">,
) {
	if (grant.status !== "ACTIVE" || grant.role !== "ADMIN" || !grant.userId) {
		return;
	}

	const admins = await ctx.db
		.query("accessGrants")
		.withIndex("by_status_and_role", (q) =>
			q.eq("status", "ACTIVE").eq("role", "ADMIN"),
		)
		.collect();

	if (!admins.some((admin) => admin.userId && admin._id !== grant._id)) {
		throw new ConvexError("The final active administrator cannot be removed");
	}
}

function grantState(grant: Doc<"accessGrants">) {
	if (grant.status === "REVOKED") return "REVOKED" as const;

	return grant.userId ? ("ACTIVE" as const) : ("AWAITING_SIGN_IN" as const);
}

export const listAccessGrants = query({
	args: {},
	returns: v.array(
		v.object({
			_id: v.id("accessGrants"),
			email: v.string(),
			name: v.optional(v.string()),
			role: roleValidator,
			status: v.union(v.literal("ACTIVE"), v.literal("REVOKED")),
			// ACTIVE grants are awaiting sign-in until the person first signs in.
			state: v.union(
				v.literal("AWAITING_SIGN_IN"),
				v.literal("ACTIVE"),
				v.literal("REVOKED"),
			),
			canManageEvents: v.boolean(),
			userId: v.optional(v.id("users")),
		}),
	),
	handler: async (ctx) => {
		const identity = await getActiveIdentity(ctx);

		if (!identity || identity.access.role !== "ADMIN") return [];
		const grants = await ctx.db.query("accessGrants").collect();

		return await Promise.all(
			grants.map(async (grant) => {
				const user = grant.userId ? await ctx.db.get("users", grant.userId) : null;

				return {
					_id: grant._id,
					email: grant.email,
					name: user?.name,
					role: grant.role,
					status: grant.status,
					state: grantState(grant),
					canManageEvents:
						grant.status === "ACTIVE" &&
						grant.role === "STUDENT" &&
						grant.canManageEvents,
					userId: grant.userId,
				};
			}),
		);
	},
});

export const grantAccess = mutation({
	args: { email: v.string(), role: roleValidator },
	returns: v.id("accessGrants"),
	handler: async (ctx, args) => {
		await requireAdmin(ctx);
		const email = normalizeEmail(args.email);

		if (!/^\S+@\S+\.\S+$/.test(email)) throw new ConvexError("Enter a valid email");

		const grant = await ctx.db
			.query("accessGrants")
			.withIndex("by_email", (q) => q.eq("email", email))
			.unique();

		if (grant && grant.role === "ADMIN" && args.role !== "ADMIN") {
			await assertNotLastAdmin(ctx, grant);
		}

		const user = await ctx.db
			.query("users")
			.withIndex("email", (q) => q.eq("email", email))
			.unique();

		const userGrant = user
			? await ctx.db
					.query("accessGrants")
					.withIndex("by_user", (q) => q.eq("userId", user._id))
					.unique()
			: null;

		if (userGrant && userGrant._id !== grant?._id) {
			throw new ConvexError("This user is already linked to another access grant");
		}

		return await saveGrant(ctx.db, {
			email,
			grant,
			userId: user?._id,
			state:
				args.role === "ADMIN"
					? { status: "ACTIVE", role: "ADMIN" }
					: {
							status: "ACTIVE",
							role: "STUDENT",
							// Only an active student keeps event management; any other path starts without it.
							canManageEvents:
								grant?.status === "ACTIVE" &&
								grant.role === "STUDENT" &&
								grant.canManageEvents,
						},
		});
	},
});

export const revokeAccess = mutation({
	args: { email: v.string() },
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireAdmin(ctx);

		const grant = await ctx.db
			.query("accessGrants")
			.withIndex("by_email", (q) => q.eq("email", normalizeEmail(args.email)))
			.unique();

		if (!grant) throw new ConvexError("Access grant not found");

		await assertNotLastAdmin(ctx, grant);
		await saveGrant(ctx.db, {
			email: grant.email,
			grant,
			state: { status: "REVOKED" },
		});

		return null;
	},
});

export const setCanManageEvents = mutation({
	args: { userId: v.id("users"), canManageEvents: v.boolean() },
	returns: v.null(),
	handler: async (ctx, args) => {
		await requireAdmin(ctx);

		const grant = await ctx.db
			.query("accessGrants")
			.withIndex("by_user", (q) => q.eq("userId", args.userId))
			.unique();

		if (!grant || grant.status !== "ACTIVE" || grant.role !== "STUDENT") {
			throw new ConvexError(
				"Event management can only be changed for active students",
			);
		}

		await saveGrant(ctx.db, {
			email: grant.email,
			grant,
			state: {
				status: "ACTIVE",
				role: "STUDENT",
				canManageEvents: args.canManageEvents,
			},
		});

		return null;
	},
});
